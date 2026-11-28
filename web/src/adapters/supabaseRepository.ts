/**
 * @file Supabase Live Mode repository implementing HubRepository via @supabase/supabase-js.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createLogger } from "../config/logger.ts";
import { assertSafeHttpUrl, detectResourceCategory } from "../domain/driveUrl.ts";
import { validateImportPayload } from "../domain/migration.ts";
import type { PublishBundlePayload, PublishBundleResult } from "../domain/publishBundle.ts";
import { buildProgressReportMarkdown } from "../domain/reports.ts";
import type {
  AllowedEmail, Announcement, AuthSession, DailyQuotesConfig, Discussion, EmailAutomationSettings, GreetingTemplates,
  HubDataset, MeetingNote, MemberProfile, PermissionMap, ProjectSettings, ReportAutomationSettings, ResourceItem,
  RoleTemplate, RoleType, ScheduleEvent, Task, TaskComment, UserPreferences, WeeklyReportArchive,
} from "../domain/types.ts";
import type {
  CreateAnnouncementInput, CreateEventInput, CreateMeetingInput, CreateResourceAnnotationInput, CreateResourceInput, CreateTaskInput,
  HubRepository, LoginInput, UpdateResourceAnnotationInput,
} from "./repository.ts";
import { buildInitialDemoDataset, DEFAULT_USER_PREFS } from "./seedBuilder.ts";
import {
  fetchAllSupabaseTables, fetchSingleSupabaseTable, supabaseAddWhitelist, supabaseArchiveRow, supabaseMaybeAutoStartPhase,
  supabaseSyncEventFeedback, supabaseSyncWhitelistUpdate, supabaseTogglePhaseChecklist,
  supabaseTogglePhaseEarlyStart, supabaseUpdateMemberPerms, supabaseUpsertPrefs, unwrapSupabase,
} from "./supabaseLoader.ts";
import { supabaseAcknowledgeItem, supabaseImportPublishBundle, supabaseRestoreArchivedRow, supabaseSubmitAdvisorReview, supabaseSubscribeRealtime, supabaseUpdatePhaseDates, supabaseUpdateTaskWithLock } from "./supabaseCollabHelpers.ts";

const logger = createLogger("adapters/supabaseRepository");

/**
 * Supabase-backed Live Mode repository reading and writing all 15+ PostgreSQL tables with RLS.
 */
export class SupabaseRepository implements HubRepository {
  readonly mode = "live" as const;
  private readonly client: SupabaseClient;
  private readonly fallbackDefaults: HubDataset;

  /**
   * Create a SupabaseRepository instance from validated env credentials or injected mock client.
   * @param options Supabase URL, anon key, seed fallback baseline, and optional client for tests.
   */
  constructor(options: { readonly url: string; readonly anonKey: string; readonly seed: Record<string, unknown>; readonly client?: SupabaseClient }) {
    this.client = options.client ?? createClient(options.url, options.anonKey);
    this.fallbackDefaults = buildInitialDemoDataset(options.seed);
    logger.info("SupabaseRepository initialized");
  }

  /**
   * Expose underlying Supabase client so Realtime Presence shares the signed-in auth session.
   * @returns Active SupabaseClient instance.
   */
  getClient(): SupabaseClient { return this.client; }

  /**
   * Incrementally refresh a single Realtime-changed table into an existing dataset snapshot.
   * @param table Changed table name.
   * @param current Existing HubDataset in state.
   * @returns Updated HubDataset snapshot.
   */
  async refreshTable(table: string, current: HubDataset): Promise<HubDataset> { return fetchSingleSupabaseTable(this.client, table, current, this.fallbackDefaults); }

  /**
   * Resolve currently authenticated Supabase Auth user against `allowed_emails` & `member_profiles`.
   * @returns Active AuthSession or null.
   */
  async getSession(): Promise<AuthSession | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error || !data.session?.user?.email) return null;
    const email = data.session.user.email.toLowerCase();
    const { data: profile } = await this.client.from("member_profiles").select("*").eq("email", email).maybeSingle();
    return profile && profile.is_active ? { user: profile as MemberProfile, mode: "live", auth_method: "password" } : null;
  }

  /**
   * Sign in via password or Magic Link OTP after checking whitelist membership.
   * @param input Login email, optional password, and auth method.
   * @returns Active AuthSession.
   */
  async login(input: LoginInput): Promise<AuthSession> {
    const email = input.email.trim().toLowerCase();
    if (input.method === "magic_link") {
      const redirectTo = window.location.origin && window.location.pathname
        ? `${window.location.origin}${window.location.pathname}`
        : window.location.href;
      const { error } = await this.client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
      if (error) {
        if (error.message.toLowerCase().includes("rate limit")) {
          throw new Error("Magic Link 寄送次數已達 Supabase 免費版每小時上限（約 2 封），請改用「信箱密碼登入」或於 Supabase 綁定自訂 SMTP。");
        }
        throw new Error(`Magic Link 寄送失敗：${error.message}`);
      }
      throw new Error(`已寄送免密碼登入連結至 ${email}，請查收信箱並點擊連結進入工作區。`);
    }
    const { error } = await this.client.auth.signInWithPassword({ email, password: input.password || "" });
    if (error) throw new Error(`登入失敗：${error.message}`);
    const session = await this.getSession();
    if (!session) { await this.logout(); throw new Error(`存取遭拒：${email} 不在啟用中的 Email 白名單內。`); }
    return session;
  }

  /**
   * Sign out current Supabase Auth session.
   */
  async logout(): Promise<void> {
    await this.client.auth.signOut();
  }

  /**
   * Load all 15+ Supabase tables into a normalized HubDataset snapshot.
   * @returns Current HubDataset from Supabase PostgreSQL.
   */
  async getDataset(): Promise<HubDataset> {
    return fetchAllSupabaseTables(this.client, this.fallbackDefaults);
  }

  /**
   * Create a new task in Supabase and trigger notification Edge Function.
   * @param input Task payload.
   * @returns Created Task.
   */
  async createTask(input: CreateTaskInput): Promise<Task> {
    const session = await this.getSession();
    const row = { title: input.title.trim(), description: input.description ?? "", status: input.status ?? "todo", priority: input.priority ?? "medium", assignees: input.assignees ?? [], tags: input.tags ?? [], due_date: input.due_date ?? null, phase_id: input.phase_id ?? null, drive_links: input.drive_links ?? [], blocked_by_task_ids: input.blocked_by_task_ids ?? [], created_by: session?.user.email ?? "" };
    const created = unwrapSupabase<Task>("tasks.insert", await this.client.from("tasks").insert(row).select("*").single());
    await supabaseMaybeAutoStartPhase(this.client, created.phase_id, created.status, session?.user.display_name ?? null);
    await this.client.functions.invoke("send-notification", { body: { trigger_type: "task_assigned", task: created } });
    return created;
  }

  /**
   * Update a task in Supabase.
   * @param taskId Task UUID.
   * @param patch Partial task fields.
   * @returns Updated Task.
   */
  async updateTask(taskId: string, patch: Partial<Task>): Promise<Task> {
    const session = await this.getSession(); const updated = await supabaseUpdateTaskWithLock(this.client, taskId, patch);
    await supabaseMaybeAutoStartPhase(this.client, updated.phase_id, updated.status, session?.user.display_name ?? null);
    return updated;
  }

  /**
   * Delete a task in Supabase (enforced by RLS `tasks.delete`).
   * Archives the row via `archived_at` instead of removing it from PostgreSQL.
   * @param taskId Task UUID.
   */
  async deleteTask(taskId: string): Promise<void> {
    const session = await this.getSession();
    await supabaseArchiveRow(this.client, "tasks", taskId, session?.user.email ?? "");
  }

  /**
   * Insert a comment into `task_comments`.
   * @param taskId Task UUID.
   * @param body Comment text.
   * @param attachmentUrl Optional link.
   * @returns Created TaskComment.
   */
  async addTaskComment(taskId: string, body: string, attachmentUrl = ""): Promise<TaskComment> {
    const s = await this.getSession();
    const safeAtt = attachmentUrl.trim() ? assertSafeHttpUrl(attachmentUrl, "留言附件") : "";
    return unwrapSupabase("task_comments.insert", await this.client.from("task_comments").insert({ task_id: taskId, author_email: s?.user.email ?? "", author_name: s?.user.display_name ?? "", body: body.trim(), mentions: [], attachment_url: safeAtt }).select("*").single()) as TaskComment;
  }

  /**
   * Toggle phase checklist completion and stamp actor + timestamp.
   * @param _phaseId Phase ID.
   * @param itemId Checklist item ID.
   */
  async togglePhaseChecklistItem(phaseId: string, itemId: string): Promise<void> { const s = await this.getSession(); await supabaseTogglePhaseChecklist(this.client, s?.user.display_name ?? null, phaseId, itemId); }

  /**
   * Add a new phase checklist item in Supabase (requires `schedule.manage`).
   * @param phaseId Parent phase ID.
   * @param title Checklist item title.
   */
  async addPhaseChecklistItem(phaseId: string, title: string): Promise<void> {
    const s = await this.getSession();
    const row = { id: `chk-${Date.now()}`, phase_id: phaseId, title: title.trim(), owner_email: s?.user.email ?? "", completed: false };
    unwrapSupabase("phase_checklists.insert", await this.client.from("phase_checklists").insert(row));
  }

  /**
   * Update an existing phase checklist item title in Supabase.
   * @param _phaseId Parent phase ID.
   * @param itemId Target checklist item ID.
   * @param title Updated title text.
   */
  async updatePhaseChecklistItem(_phaseId: string, itemId: string, title: string): Promise<void> {
    unwrapSupabase("phase_checklists.update", await this.client.from("phase_checklists").update({ title: title.trim() }).eq("id", itemId));
  }

  /**
   * Delete a phase checklist item from Supabase (requires `schedule.manage`).
   * @param _phaseId Parent phase ID.
   * @param itemId Target checklist item ID.
   */
  async deletePhaseChecklistItem(_phaseId: string, itemId: string): Promise<void> {
    unwrapSupabase("phase_checklists.delete", await this.client.from("phase_checklists").delete().eq("id", itemId));
  }

  /**
   * Persist reordered checklist items for a phase in Supabase.
   * @param _phaseId Parent phase ID.
   * @param orderedItemIds Checklist item IDs in desired order.
   */
  async reorderPhaseChecklist(_phaseId: string, orderedItemIds: readonly string[]): Promise<void> {
    for (let idx = 0; idx < orderedItemIds.length; idx += 1) {
      unwrapSupabase(
        "phase_checklists.reorder",
        await this.client.from("phase_checklists").update({ order_index: idx }).eq("id", orderedItemIds[idx]),
      );
    }
  }

  /**
   * Mark or revert early execution on a future phase for pre-work.
   * @param phaseId Phase ID.
   * @param started True to mark early-started, false to revert.
   */
  async togglePhaseEarlyStart(phaseId: string, started: boolean): Promise<void> { const s = await this.getSession(); await supabaseTogglePhaseEarlyStart(this.client, s?.user.display_name ?? null, phaseId, started); }

  /**
   * Update start and end dates on a project phase in Supabase.
   * @param phaseId Phase ID.
   * @param startDate YYYY-MM-DD start date.
   * @param endDate YYYY-MM-DD end date.
   */
  async updatePhaseDates(phaseId: string, startDate: string, endDate: string): Promise<void> { await supabaseUpdatePhaseDates(this.client, phaseId, startDate, endDate); }

  /**
   * Update a phase's title and deliverables array in Supabase.
   * @param phaseId Target phase ID.
   * @param title Updated phase title.
   * @param deliverables Updated deliverables list.
   */
  async updatePhaseDetails(phaseId: string, title: string, deliverables: readonly string[]): Promise<void> {
    const cleanTitle = title.trim();
    if (!cleanTitle) throw new Error("階段名稱不可為空白");
    const cleanDeliverables = deliverables.map((d) => d.trim()).filter(Boolean);
    unwrapSupabase(
      "phases.update",
      await this.client.from("phases").update({ title: cleanTitle, deliverables: cleanDeliverables }).eq("id", phaseId),
    );
  }

  /**
   * Persist reordered phases in Supabase by updating `order_index`.
   * @param orderedPhaseIds Phase IDs in desired display order.
   */
  async reorderPhases(orderedPhaseIds: readonly string[]): Promise<void> {
    for (let idx = 0; idx < orderedPhaseIds.length; idx += 1) {
      unwrapSupabase(
        "phases.reorder",
        await this.client.from("phases").update({ order_index: idx + 1 }).eq("id", orderedPhaseIds[idx]),
      );
    }
  }

  /**
   * Batch-import an AI-structured publish bundle in Supabase.
   * @param payload Validated PublishBundlePayload.
   * @returns Imported counts summary.
   */
  async importPublishBundle(payload: PublishBundlePayload): Promise<PublishBundleResult> {
    const s = await this.getSession();
    return supabaseImportPublishBundle(this.client, s?.user.email ?? "", s?.user.display_name ?? "團隊成員", payload);
  }

  /**
   * Update blocked state on a project phase.
   * @param phaseId Phase ID.
   * @param blocked Blocked flag.
   * @param reason Blocked reason.
   */
  async togglePhaseBlocked(phaseId: string, blocked: boolean, reason: string): Promise<void> { unwrapSupabase("phases.update", await this.client.from("phases").update({ blocked, blocked_reason: reason }).eq("id", phaseId)); }

  /**
   * Insert a schedule event in Supabase.
   * @param input Event payload.
   * @returns Created ScheduleEvent.
   */
  async createScheduleEvent(input: CreateEventInput): Promise<ScheduleEvent> { return unwrapSupabase("schedule_events.insert", await this.client.from("schedule_events").insert({ ...input, status: "upcoming", feedback: "" }).select("*").single()) as ScheduleEvent; }

  /**
   * Update core fields on an existing schedule event in Supabase.
   * @param eventId Target ScheduleEvent ID.
   * @param patch Partial ScheduleEvent fields to update.
   */
  async updateScheduleEvent(eventId: string, patch: Partial<Omit<ScheduleEvent, "id">>): Promise<void> {
    const cleanPatch: Record<string, unknown> = { ...patch };
    delete cleanPatch.event_type_label;
    unwrapSupabase("schedule_events.update", await this.client.from("schedule_events").update(cleanPatch).eq("id", eventId));
  }

  /**
   * Delete a schedule event from Supabase (requires `schedule.manage` RLS permission).
   * @param eventId Target ScheduleEvent ID.
   */
  async deleteScheduleEvent(eventId: string): Promise<void> { unwrapSupabase("schedule_events.delete", await this.client.from("schedule_events").delete().eq("id", eventId)); }

  /**
   * Toggle a schedule event's checklist item inside JSONB array.
   * @param eventId Event ID.
   * @param itemId Checklist item ID.
   */
  async toggleEventChecklistItem(eventId: string, itemId: string): Promise<void> {
    const evt = unwrapSupabase("schedule_events.get", await this.client.from("schedule_events").select("*").eq("id", eventId).single()) as ScheduleEvent;
    const checklist = evt.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c));
    unwrapSupabase("schedule_events.update", await this.client.from("schedule_events").update({ checklist }).eq("id", eventId));
  }

  /**
   * Update advisor feedback text on a schedule event.
   * @param eventId Event ID.
   * @param feedback Feedback text.
   */
  async updateEventFeedback(eventId: string, feedback: string): Promise<void> { await supabaseSyncEventFeedback(this.client, eventId, feedback); }

  /**
   * Create a meeting note in `meeting_notes`.
   * @param input Meeting note fields.
   * @returns Created MeetingNote.
   */
  async createMeetingNote(input: CreateMeetingInput): Promise<MeetingNote> {
    const session = await this.getSession();
    const created = unwrapSupabase("meeting_notes.insert", await this.client.from("meeting_notes").insert({ ...input, action_items: (input.action_items ?? []).map((a) => ({ ...a, converted_task_id: null })), created_by: session?.user.email ?? "" }).select("*").single()) as MeetingNote;
    if (created.related_event_id && created.advisor_feedback) await supabaseSyncEventFeedback(this.client, created.related_event_id, created.advisor_feedback);
    return created;
  }

  /**
   * Convert a meeting action item into a task and link its ID.
   * @param meetingId Meeting note ID.
   * @param actionItemId Action item ID.
   * @returns Created Task.
   */
  async convertActionItemToTask(meetingId: string, actionItemId: string): Promise<Task> {
    const note = unwrapSupabase("meeting_notes.get", await this.client.from("meeting_notes").select("*").eq("id", meetingId).single()) as MeetingNote;
    const item = note.action_items.find((a) => a.id === actionItemId);
    if (!item) throw new Error("找不到會議待辦項目。");
    const task = await this.createTask({ title: item.title, assignees: item.assignee_email ? [item.assignee_email] : [], due_date: item.due_date });
    const nextItems = note.action_items.map((a) => (a.id === actionItemId ? { ...a, converted_task_id: task.id } : a));
    unwrapSupabase("meeting_notes.link", await this.client.from("meeting_notes").update({ action_items: nextItems }).eq("id", meetingId));
    return task;
  }

  /**
   * Create a discussion thread.
   * @param title Topic title.
   * @param items Decision points.
   * @param phaseId Optional linked project phase ID.
   * @returns Created Discussion.
   */
  async createDiscussion(title: string, items: readonly string[], phaseId: string | null = null): Promise<Discussion> {
    const session = await this.getSession();
    const res = await this.client.from("discussions").insert({
      title, author_email: session?.user.email ?? "", status: "open", items, replies: [], converted_task_ids: [],
      phase_id: phaseId ?? null,
    }).select("*").single();
    return unwrapSupabase("discussions.insert", res) as Discussion;
  }

  /**
   * Append a reply to a discussion thread.
   * @param discussionId Discussion ID.
   * @param body Reply text.
   */
  async addDiscussionReply(discussionId: string, body: string): Promise<void> {
    const session = await this.getSession();
    const disc = unwrapSupabase("discussions.get", await this.client.from("discussions").select("*").eq("id", discussionId).single()) as Discussion;
    const replies = [...disc.replies, {
      id: crypto.randomUUID(), author_email: session?.user.email ?? "",
      author_name: session?.user.display_name ?? "", body, created_at: new Date().toISOString(),
    }];
    unwrapSupabase("discussions.reply", await this.client.from("discussions").update({ replies }).eq("id", discussionId));
  }

  /**
   * Toggle open/resolved status on a discussion.
   * @param discussionId Discussion ID.
   */
  async toggleDiscussionStatus(discussionId: string): Promise<void> {
    const session = await this.getSession();
    const disc = unwrapSupabase("discussions.get", await this.client.from("discussions").select("*").eq("id", discussionId).single()) as Discussion;
    const nextStatus = disc.status === "open" ? "resolved" : "open";
    unwrapSupabase("discussions.status", await this.client.from("discussions").update({ status: nextStatus, resolved_by: nextStatus === "resolved" ? session?.user.display_name ?? null : null, resolved_at: nextStatus === "resolved" ? new Date().toISOString() : null }).eq("id", discussionId));
  }

  /**
   * Convert a discussion item into a tracked task.
   * @param discussionId Discussion ID.
   * @param itemText Decision text.
   * @returns Created Task.
   */
  async convertDiscussionToTask(discussionId: string, itemText: string): Promise<Task> {
    const task = await this.createTask({ title: itemText, tags: ["討論轉任務"] });
    const disc = unwrapSupabase("discussions.get", await this.client.from("discussions").select("*").eq("id", discussionId).single()) as Discussion;
    unwrapSupabase("discussions.link", await this.client.from("discussions").update({ converted_task_ids: [...disc.converted_task_ids, task.id] }).eq("id", discussionId));
    return task;
  }

  /**
   * Publish an announcement in Supabase.
   * @param input Announcement fields.
   * @returns Created Announcement.
   */
  async createAnnouncement(input: CreateAnnouncementInput): Promise<Announcement> {
    const s = await this.getSession();
    return unwrapSupabase("announcements.insert", await this.client.from("announcements").insert({ ...input, author_email: s?.user.email ?? "", author_name: s?.user.display_name ?? "" }).select("*").single()) as Announcement;
  }

  /**
   * Toggle pin state on an announcement.
   * @param announcementId Announcement ID.
   */
  async togglePinAnnouncement(announcementId: string): Promise<void> {
    const cur = unwrapSupabase("announcements.get", await this.client.from("announcements").select("is_pinned").eq("id", announcementId).single()) as { is_pinned: boolean };
    unwrapSupabase("announcements.pin", await this.client.from("announcements").update({ is_pinned: !cur.is_pinned }).eq("id", announcementId));
  }

  /**
   * Delete an announcement.
   * Archives the announcement in DB instead of hard-deleting it.
   * @param announcementId Announcement ID.
   */
  async deleteAnnouncement(announcementId: string): Promise<void> { const s = await this.getSession(); await supabaseArchiveRow(this.client, "announcements", announcementId, s?.user.email ?? ""); }

  /**
   * Create a resource entry in `resources`.
   * @param input Resource metadata.
   * @returns Created ResourceItem.
   */
  async createResource(input: CreateResourceInput): Promise<ResourceItem> {
    const s = await this.getSession();
    const safeUrl = assertSafeHttpUrl(input.url, "資源連結");
    return unwrapSupabase("resources.insert", await this.client.from("resources").insert({ title: input.title, category: input.category ?? detectResourceCategory(safeUrl), url: safeUrl, description: input.description ?? "", source: input.source ?? "manual", added_by: s?.user.email ?? "" }).select("*").single()) as ResourceItem;
  }

  /**
   * Delete a resource link.
   * Archives the resource link in DB instead of hard-deleting it.
   * @param resourceId Resource ID.
   */
  async deleteResource(resourceId: string): Promise<void> { const s = await this.getSession(); await supabaseArchiveRow(this.client, "resources", resourceId, s?.user.email ?? ""); }

  /**
   * Update resource description/comment or category in Supabase.
   * @param resourceId Resource ID.
   * @param patch Updated description or category.
   */
  async updateResource(resourceId: string, patch: { readonly description?: string; readonly category?: ResourceItem["category"] }): Promise<void> {
    unwrapSupabase("resources.update", await this.client.from("resources").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", resourceId));
  }

  /**
   * Create a PDF highlight or note annotation in Supabase `resource_annotations`.
   * @param input Annotation payload.
   * @returns Created ResourceAnnotation record.
   */
  async createResourceAnnotation(input: CreateResourceAnnotationInput): Promise<HubDataset["resource_annotations"][number]> {
    const s = await this.getSession();
    return unwrapSupabase(
      "resource_annotations.insert",
      await this.client
        .from("resource_annotations")
        .insert({
          resource_id: input.resource_id,
          page_number: Math.max(1, Math.floor(input.page_number)),
          kind: input.kind,
          color: input.color,
          quote: (input.quote ?? "").trim(),
          note: (input.note ?? "").trim(),
          rects: input.rects ?? [],
          author_email: s?.user.email ?? "",
          author_name: s?.user.display_name || s?.user.nickname || s?.user.email || "",
        })
        .select("*")
        .single(),
    ) as HubDataset["resource_annotations"][number];
  }

  /**
   * Update a PDF annotation's note or highlight color in Supabase.
   * @param annotationId Target annotation ID.
   * @param patch Updated quote, note, or color fields.
   */
  async updateResourceAnnotation(annotationId: string, patch: UpdateResourceAnnotationInput): Promise<void> {
    unwrapSupabase(
      "resource_annotations.update",
      await this.client
        .from("resource_annotations")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", annotationId),
    );
  }

  /**
   * Delete a PDF annotation in Supabase.
   * @param annotationId Target annotation ID.
   */
  async deleteResourceAnnotation(annotationId: string): Promise<void> {
    unwrapSupabase(
      "resource_annotations.delete",
      await this.client.from("resource_annotations").delete().eq("id", annotationId),
    );
  }

  /**
   * Restore an archived item in Supabase.
   * @param entity Target table.
   * @param id Record ID.
   */
  async restoreArchivedItem(entity: "tasks" | "announcements" | "resources", id: string): Promise<void> { await supabaseRestoreArchivedRow(this.client, entity, id); }

  /**
   * Append read acknowledgement for active user in Supabase.
   * @param entity Target table.
   * @param id Record ID.
   */
  async acknowledgeItem(entity: "announcements" | "meeting_notes", id: string): Promise<void> { const s = await this.getSession(); if (s?.user.email) await supabaseAcknowledgeItem(this.client, entity, id, s.user.email); }

  /**
   * Persist advisor/admin review status and note in Supabase.
   * @param entity Target table.
   * @param id Record ID.
   * @param status Review verdict.
   * @param note Review feedback.
   */
  async submitAdvisorReview(entity: "phases" | "meeting_notes", id: string, status: "approved" | "changes_requested", note: string): Promise<void> { await supabaseSubmitAdvisorReview(this.client, entity, id, status, note); }

  /**
   * Subscribe to Realtime database updates across collaboration tables.
   * @param onChange Callback invoked on remote change events.
   * @returns Cleanup unsubscribe function.
   */
  subscribeChanges(onChange: (table?: string) => void): () => void { return supabaseSubscribeRealtime(this.client, onChange); }

  /**
   * Add a whitelisted email & profile in Supabase.
   * @param entry Whitelist entry fields.
   */
  async addWhitelistEntry(entry: Omit<AllowedEmail, "student_id"> & { student_id?: string }): Promise<void> { await supabaseAddWhitelist(this.client, entry); }

  /**
   * Update whitelist entry fields in Supabase.
   * @param email Member email.
   * @param patch Partial whitelist fields.
   */
  async updateWhitelistEntry(email: string, patch: Partial<AllowedEmail>): Promise<void> { await supabaseSyncWhitelistUpdate(this.client, email, patch); }

  /**
   * Update a role template in `role_templates`.
   * @param role Target role.
   * @param permissions Full permission map.
   * @returns Updated RoleTemplate.
   */
  async updateRoleTemplate(role: RoleType, permissions: PermissionMap): Promise<RoleTemplate> { return unwrapSupabase("role_templates.update", await this.client.from("role_templates").update({ permissions }).eq("role", role).select("*").single()) as RoleTemplate; }

  /**
   * Update a member's dynamic 14-permission JSONB column.
   * @param email Member email.
   * @param patch Partial permission toggles.
   */
  async updateMemberPermissions(email: string, patch: Partial<PermissionMap>): Promise<void> { await supabaseUpdateMemberPerms(this.client, email, patch); }

  /**
   * Update `email_automation_settings` singleton row.
   * @param patch Partial settings.
   */
  async updateEmailAutomation(patch: Partial<EmailAutomationSettings>): Promise<void> { unwrapSupabase("email_automation_settings.update", await this.client.from("email_automation_settings").update(patch).eq("id", "singleton")); }

  /**
   * Update `report_automation_settings` singleton row.
   * @param patch Partial report settings.
   */
  async updateReportAutomation(patch: Partial<ReportAutomationSettings>): Promise<void> { unwrapSupabase("report_automation_settings.update", await this.client.from("report_automation_settings").update(patch).eq("id", "singleton")); }

  /**
   * Update `project_settings` singleton row.
   * @param patch Partial project settings.
   */
  async updateProjectSettings(patch: Partial<ProjectSettings>): Promise<void> { unwrapSupabase("project_settings.update", await this.client.from("project_settings").update(patch).eq("id", "singleton")); }

  /**
   * Update greeting templates and daily quotes in `project_settings`.
   * @param greetings Greeting templates.
   * @param quotes Daily quotes config.
   */
  async updateGreetingsAndQuotes(greetings: GreetingTemplates, quotes: DailyQuotesConfig): Promise<void> { unwrapSupabase("project_settings.greetings", await this.client.from("project_settings").update({ greeting_templates: greetings, daily_quotes: quotes }).eq("id", "singleton")); }

  /**
   * Trigger Supabase Edge Function `check-due-reminders` on demand.
   * @param todayDate Optional reference date.
   * @returns Count of queued reminders.
   */
  async runDueReminderScan(todayDate?: string): Promise<number> {
    const { data, error } = await this.client.functions.invoke("check-due-reminders", { body: { todayDate } });
    if (error) throw new Error(`Edge Function 掃描失敗：${error.message}`);
    return Number((data as { count?: number } | null)?.count ?? 0);
  }

  /**
   * Generate and archive a Daily or Weekly progress report into `weekly_reports`.
   * @param reportType Report type.
   * @param todayDate Optional reference date.
   * @returns Created WeeklyReportArchive.
   */
  async generateAndArchiveReport(reportType: "daily" | "weekly", todayDate = new Date().toISOString().slice(0, 10)): Promise<WeeklyReportArchive> {
    const markdown = buildProgressReportMarkdown(await this.getDataset(), reportType, todayDate);
    const res = await this.client.from("weekly_reports").insert({
      report_type: reportType, period_label: `${todayDate} ${reportType === "daily" ? "日報" : "週報"}`, markdown,
    }).select("*").single();
    return unwrapSupabase("weekly_reports.insert", res) as WeeklyReportArchive;
  }

  /**
   * Persist user theme preferences to `user_preferences`.
   * @param patch Partial preference fields.
   * @returns Updated UserPreferences.
   */
  async updateUserPreferences(patch: Partial<UserPreferences>): Promise<UserPreferences> {
    const session = await this.getSession();
    if (!session?.user.email) return { ...DEFAULT_USER_PREFS, ...patch };
    return supabaseUpsertPrefs(this.client, session.user.email, DEFAULT_USER_PREFS, patch);
  }

  /**
   * Export full Live dataset snapshot as JSON backup.
   * @returns Formatted JSON string.
   */
  async exportDatasetJson(): Promise<string> {
    return JSON.stringify(await this.getDataset(), null, 2);
  }

  /**
   * Validate JSON backup payload in Live Mode.
   * @param jsonText Uploaded JSON string.
   * @returns Current dataset after validation.
   */
  async importDatasetJson(jsonText: string): Promise<HubDataset> {
    validateImportPayload(jsonText);
    logger.warn("Live Mode import validated; please apply bulk imports via Supabase SQL to preserve audit integrity");
    return this.getDataset();
  }

  /**
   * Live Mode never wipes production database tables.
   * @returns Never returns normally.
   */
  async resetDemoDataset(): Promise<HubDataset> {
    throw new Error("Live Mode 保護機制：線上資料庫禁止一鍵重置。");
  }
}
