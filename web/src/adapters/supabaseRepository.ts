/**
 * @file Supabase Live Mode repository implementing HubRepository via @supabase/supabase-js.
 */
import { createLogger } from "../config/logger.ts";
import { assertSafeHttpUrl, detectResourceCategory } from "../domain/driveUrl.ts";
import { renumberPhaseTitle } from "../domain/phaseOrder.ts";
import { findMatchingTask, resolveMeetingActionTask } from "../domain/workSync.ts";
import type { PublishBundlePayload, PublishBundleResult } from "../domain/publishBundle.ts";
import type { Announcement, Discussion, HubDataset, MeetingNote, ResourceItem, ScheduleEvent, Task, TaskComment } from "../domain/types.ts";
import type { CreateAnnouncementInput, CreateEventInput, CreateMeetingInput, CreateResourceAnnotationInput, CreateResourceInput, CreateTaskInput, HubRepository, UpdateResourceAnnotationInput } from "./repository.ts";
import { supabaseArchiveRow, supabaseMaybeAutoStartPhase, supabaseSyncEventFeedback, supabaseTogglePhaseChecklist, supabaseTogglePhaseEarlyStart, unwrapSupabase } from "./supabaseLoader.ts";
import { supabaseAcknowledgeItem, supabaseImportPublishBundle, supabaseReconcileWorkLinks, supabaseRestoreArchivedRow, supabaseSubmitAdvisorReview, supabaseSyncChecklistsFromTask, supabaseUpdatePhaseDates, supabaseUpdateTaskWithLock } from "./supabaseCollabHelpers.ts";
import { SupabaseRepositoryCore } from "./supabaseRepositoryCore.ts";

const logger = createLogger("adapters/supabaseRepository");

/**
 * Supabase-backed Live Mode repository reading and writing all 15+ PostgreSQL tables with RLS.
 */
export class SupabaseRepository extends SupabaseRepositoryCore implements HubRepository {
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
    if (patch.status !== undefined || patch.phase_id !== undefined) {
      await supabaseSyncChecklistsFromTask(this.client, updated, session?.user.display_name ?? null);
    }
    return updated;
  }

  /**
   * Delete a task in Supabase (enforced by RLS `tasks.delete`).
   * Archives the row via `archived_at` instead of removing it from PostgreSQL.
   * @param taskId Task UUID.
   */
  async deleteTask(taskId: string): Promise<void> {
    const session = await this.getSession();
    logger.info("archive task", { taskId });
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
    const existing = unwrapSupabase(
      "phases.select",
      await this.client.from("phases").select("id,title").in("id", [...orderedPhaseIds]),
    ) as ReadonlyArray<{ readonly id: string; readonly title: string }> | null;
    const titleById = new Map((existing ?? []).map((row) => [row.id, row.title]));
    for (let idx = 0; idx < orderedPhaseIds.length; idx += 1) {
      const id = orderedPhaseIds[idx];
      const currentTitle = titleById.get(id);
      const patch = currentTitle !== undefined
        ? { order_index: idx + 1, title: renumberPhaseTitle(currentTitle, idx + 1) }
        : { order_index: idx + 1 };
      unwrapSupabase(
        "phases.reorder",
        await this.client.from("phases").update(patch).eq("id", id),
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
    logger.info("import publish bundle start");
    const result = await supabaseImportPublishBundle(this.client, s?.user.email ?? "", s?.user.display_name ?? "團隊成員", payload);
    await this.reconcileWorkLinks().catch((err) => logger.warn("post-bundle reconcile skipped", err instanceof Error ? err.message : String(err)));
    return result;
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
  async deleteScheduleEvent(eventId: string): Promise<void> { logger.info("delete schedule event", { eventId }); unwrapSupabase("schedule_events.delete", await this.client.from("schedule_events").delete().eq("id", eventId)); }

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
    const { data: existingRows } = await this.client.from("tasks").select("*").is("archived_at", null);
    const existing = resolveMeetingActionTask(item, (Array.isArray(existingRows) ? existingRows : []) as Task[]);
    const task = existing ?? await this.createTask({ title: item.title, assignees: item.assignee_email ? [item.assignee_email] : [], due_date: item.due_date });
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
    const disc = unwrapSupabase("discussions.get", await this.client.from("discussions").select("*").eq("id", discussionId).single()) as Discussion;
    const { data: existingRows } = await this.client.from("tasks").select("*").is("archived_at", null);
    const allTasks = (Array.isArray(existingRows) ? existingRows : []) as Task[];
    const existing = findMatchingTask(allTasks, itemText, disc.phase_id ?? undefined) ?? findMatchingTask(allTasks, itemText);
    const task = existing ?? await this.createTask({ title: itemText, phase_id: disc.phase_id ?? null, tags: ["討論轉任務"] });
    const nextIds = disc.converted_task_ids.includes(task.id) ? disc.converted_task_ids : [...disc.converted_task_ids, task.id];
    unwrapSupabase("discussions.link", await this.client.from("discussions").update({ converted_task_ids: nextIds }).eq("id", discussionId));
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
  async updateResource(resourceId: string, patch: { readonly title?: string; readonly url?: string; readonly description?: string; readonly category?: ResourceItem["category"] }): Promise<void> {
    const safePatch = {
      ...patch,
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.url !== undefined ? { url: assertSafeHttpUrl(patch.url, "資源連結") } : {}),
      updated_at: new Date().toISOString(),
    };
    unwrapSupabase("resources.update", await this.client.from("resources").update(safePatch).eq("id", resourceId));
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
   * Scan and link matching unlinked meeting action items, discussions, and phase checklists to existing Supabase tasks.
   * @returns Counts of patched meetings, discussions, and phase checklists.
   */
  async reconcileWorkLinks(): Promise<{ readonly meetings: number; readonly discussions: number; readonly checklists: number }> {
    const session = await this.getSession();
    const ds = await this.getDataset();
    const counts = await supabaseReconcileWorkLinks(this.client, ds, session?.user.display_name ?? null);
    logger.info("supabase reconcileWorkLinks completed", counts);
    return counts;
  }
}
