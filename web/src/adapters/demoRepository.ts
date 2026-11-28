/**
 * @file Full offline-capable DemoRepository backed by versioned localStorage and seed/project-seed.json.
 */
import { createLogger } from "../config/logger.ts";
import { CURRENT_SCHEMA_VERSION, migrateHubDataset, validateImportPayload } from "../domain/migration.ts";
import type { PublishBundlePayload, PublishBundleResult } from "../domain/publishBundle.ts";
import type {
  AllowedEmail, Announcement, AuthSession, DailyQuotesConfig, Discussion, EmailAutomationSettings, GreetingTemplates,
  HubDataset, MeetingNote, MemberProfile, PermissionMap, ProjectSettings, ReportAutomationSettings, ResourceItem,
  RoleTemplate, RoleType, ScheduleEvent, Task, TaskComment, UserPreferences, WeeklyReportArchive,
} from "../domain/types.ts";
import { applyAddWhitelist, applyArchiveReport, applyAutomationPatch, applyDueScan, applyProjectSettingsPatch, applyUpdateMemberPerms, applyUpdateRoleTemplate, applyUpdateWhitelist, applyWhitelistLogin } from "./demoAdminActions.ts";
import { applyCreateAnnouncement, applyCreateDiscussion, applyCreateEvent, applyCreateMeeting, applyCreateResource, applyDeleteEvent, applyDeleteResource, applyEditScheduleEvent, applyManagePhaseChecklist, applyModifyAnnouncement, applyReorderPhaseChecklist, applyReorderPhases, applyTogglePhaseBlocked, applyTogglePhaseEarlyStart, applyTogglePhaseItem, applyUpdateDiscussion, applyUpdatePhaseDetails, applyUpdateResource, applyUpdateScheduleEvent } from "./demoCollabActions.ts";
import { applyAcknowledgeItem, applyAdvisorReview, applyPublishBundle, applyRestoreArchivedItem, applyUpdatePhaseDates } from "./demoCollabExtras.ts";
import { appendAudit, requirePerm } from "./demoMutations.ts";
import { applyAddTaskComment, applyCreateTask, applyDeleteTask, applyUpdateTask } from "./demoTaskActions.ts";
import type { CreateAnnouncementInput, CreateEventInput, CreateMeetingInput, CreateResourceAnnotationInput, CreateResourceInput, CreateTaskInput, HubRepository, LoginInput, StorageLike, UpdateResourceAnnotationInput } from "./repository.ts";
import { buildInitialDemoDataset, DEFAULT_USER_PREFS } from "./seedBuilder.ts";

const logger = createLogger("adapters/demoRepository");
const DATA_KEY = "jph_demo_data_v1";
const SESSION_KEY = "jph_demo_session_v1";

/**
 * Resolve browser localStorage safely when running in Node tests vs browser.
 * @param override Optional injected storage implementation.
 * @returns StorageLike implementation.
 */
function resolveStorage(override?: StorageLike): StorageLike {
  if (override) return override;
  if (typeof localStorage !== "undefined") return localStorage;
  const mem = new Map<string, string>();
  return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };
}

/**
 * Complete Demo Mode repository persisting to versioned localStorage without touching code files.
 */
export class DemoRepository implements HubRepository {
  readonly mode = "demo" as const;
  private readonly storage: StorageLike;
  private readonly defaults: HubDataset;
  private dataset: HubDataset;
  private currentUserEmail: string | null;
  private authMethod: AuthSession["auth_method"];

  /**
   * Initialize DemoRepository from storage (migrating older schemas non-destructively).
   * @param options Seed JSON payload and optional StorageLike instance for tests.
   */
  constructor(options: { readonly seed: Record<string, unknown>; readonly storage?: StorageLike }) {
    this.storage = resolveStorage(options.storage);
    this.defaults = buildInitialDemoDataset(options.seed);
    this.dataset = this.loadOrInitDataset();
    this.currentUserEmail = this.storage.getItem(SESSION_KEY);
    this.authMethod = "demo_switch";
    logger.info("DemoRepository initialized");
  }

  /**
   * Load persisted Demo dataset from storage and apply non-destructive schema migration.
   * @returns Migrated HubDataset.
   */
  private loadOrInitDataset(): HubDataset {
    const raw = this.storage.getItem(DATA_KEY);
    if (!raw) {
      this.storage.setItem(DATA_KEY, JSON.stringify(this.defaults));
      return this.defaults;
    }
    try {
      const migrated = migrateHubDataset(JSON.parse(raw) as unknown, this.defaults);
      if (migrated.schema_version !== CURRENT_SCHEMA_VERSION || raw.length < 10) this.storage.setItem(DATA_KEY, JSON.stringify(migrated));
      return migrated;
    } catch {
      logger.warn("failed to parse stored demo dataset; keeping defaults");
      return this.defaults;
    }
  }

  /**
   * Persist updated dataset snapshot to versioned localStorage.
   * @param next Next HubDataset state.
   * @returns Persisted HubDataset.
   */
  private save(next: HubDataset): HubDataset {
    this.dataset = next;
    this.storage.setItem(DATA_KEY, JSON.stringify(next));
    return next;
  }

  /**
   * Look up currently signed-in active member profile.
   * @returns Active MemberProfile or null.
   */
  private actor(): MemberProfile | null {
    if (!this.currentUserEmail) return null;
    return this.dataset.member_profiles.find((m) => m.email.toLowerCase() === this.currentUserEmail?.toLowerCase() && m.is_active) ?? null;
  }

  /**
   * Ensure a signed-in active member exists before executing mutations.
   * @returns Authenticated MemberProfile.
   */
  private requireActor(): MemberProfile {
    const actor = this.actor();
    if (!actor) throw new Error("請先登入。");
    return actor;
  }

  /**
   * Retrieve active authenticated session if present and still whitelisted.
   * @returns AuthSession or null.
   */
  async getSession(): Promise<AuthSession | null> {
    const user = this.actor();
    return user ? { user, mode: "demo", auth_method: this.authMethod } : null;
  }

  /**
   * Authenticate against `allowed_emails` whitelist (supporting member & advisor Magic Link).
   * @param input Login email and optional auth method.
   * @returns Active AuthSession.
   */
  async login(input: LoginInput): Promise<AuthSession> {
    this.authMethod = input.method ?? "demo_switch"; const { next, profile } = applyWhitelistLogin(this.dataset, input.email, this.authMethod);
    this.currentUserEmail = profile.email; this.storage.setItem(SESSION_KEY, profile.email); this.save(next);
    return { user: profile, mode: "demo", auth_method: this.authMethod };
  }

  /** Sign out current Demo actor. */
  async logout(): Promise<void> { this.currentUserEmail = null; this.storage.removeItem(SESSION_KEY); }

  /**
   * Return current dataset snapshot.
   * @returns HubDataset snapshot.
   */
  async getDataset(): Promise<HubDataset> { return this.dataset; }

  /**
   * Create a new task, queue assignment email, and append audit log.
   * @param input Task fields.
   * @returns Created Task record.
   */
  async createTask(input: CreateTaskInput): Promise<Task> { const res = applyCreateTask(this.dataset, requirePerm(this.actor(), "tasks.create", "建立任務"), input); this.save(res.next); return res.task; }

  /**
   * Update a task with dynamic ownership/permission checks and Before->After audit diff.
   * @param taskId Target task ID.
   * @param patch Partial task fields to update.
   * @returns Updated Task record.
   */
  async updateTask(taskId: string, patch: Partial<Task>): Promise<Task> { const res = applyUpdateTask(this.dataset, this.actor(), taskId, patch); this.save(res.next); return res.task; }

  /**
   * Delete a task when caller holds `tasks.delete` permission.
   * @param taskId Target task ID.
   */
  async deleteTask(taskId: string): Promise<void> { this.save(applyDeleteTask(this.dataset, requirePerm(this.actor(), "tasks.delete", "刪除任務"), taskId)); }

  /**
   * Add a comment with `@mention` extraction to a task card.
   * @param taskId Target task ID.
   * @param body Comment text.
   * @param attachmentUrl Optional screenshot or Drive URL.
   * @returns Created TaskComment.
   */
  async addTaskComment(taskId: string, body: string, attachmentUrl = ""): Promise<TaskComment> { const res = applyAddTaskComment(this.dataset, this.requireActor(), { taskId, body, attachmentUrl }); this.save(res.next); return res.comment; }

  /**
   * Toggle a Gantt phase checklist item and auto-stamp `completed_by` and `completed_at`.
   * @param phaseId Phase ID.
   * @param itemId Checklist item ID.
   */
  async togglePhaseChecklistItem(phaseId: string, itemId: string): Promise<void> { this.save(applyTogglePhaseItem(this.dataset, this.requireActor(), phaseId, itemId)); }
  async addPhaseChecklistItem(phaseId: string, title: string): Promise<void> { this.save(applyManagePhaseChecklist(this.dataset, requirePerm(this.actor(), "schedule.manage", "新增階段細項"), { op: "add", phaseId, title })); }
  async updatePhaseChecklistItem(phaseId: string, itemId: string, title: string): Promise<void> { this.save(applyManagePhaseChecklist(this.dataset, requirePerm(this.actor(), "schedule.manage", "編輯階段細項"), { op: "edit", phaseId, itemId, title })); }
  async deletePhaseChecklistItem(phaseId: string, itemId: string): Promise<void> { this.save(applyManagePhaseChecklist(this.dataset, requirePerm(this.actor(), "schedule.manage", "刪除階段細項"), { op: "delete", phaseId, itemId })); }

  /**
   * Reorder checklist items within a phase in Demo Mode.
   * @param phaseId Target phase ID.
   * @param orderedItemIds Checklist item IDs in desired order.
   */
  async reorderPhaseChecklist(phaseId: string, orderedItemIds: readonly string[]): Promise<void> { this.save(applyReorderPhaseChecklist(this.dataset, requirePerm(this.actor(), "schedule.manage", "調整階段細項排序"), phaseId, orderedItemIds)); }

  /**
   * Mark or clear blocked state on a project phase.
   * @param phaseId Target phase ID.
   * @param blocked New blocked flag.
   * @param reason Reason description when blocked.
   */
  async togglePhaseBlocked(phaseId: string, blocked: boolean, reason: string): Promise<void> { this.save(applyTogglePhaseBlocked(this.dataset, requirePerm(this.actor(), "schedule.manage", "管理行程與階段"), phaseId, blocked, reason)); }

  /**
   * Mark or revert early execution on a future phase for pre-work.
   * @param phaseId Target phase ID.
   * @param started True to start early, false to revert.
   */
  async togglePhaseEarlyStart(phaseId: string, started: boolean): Promise<void> { this.save(applyTogglePhaseEarlyStart(this.dataset, this.actor(), phaseId, started)); }

  /**
   * Update start and end dates on a project phase in Demo Mode.
   * @param phaseId Target phase ID.
   * @param startDate YYYY-MM-DD start date.
   * @param endDate YYYY-MM-DD end date.
   */
  async updatePhaseDates(phaseId: string, startDate: string, endDate: string): Promise<void> { this.save(applyUpdatePhaseDates(this.dataset, requirePerm(this.actor(), "schedule.manage", "調整階段日期"), phaseId, startDate, endDate)); }

  /**
   * Update phase title and deliverables in Demo Mode.
   * @param phaseId Target phase ID.
   * @param title Updated phase title.
   * @param deliverables Updated deliverables list.
   */
  async updatePhaseDetails(phaseId: string, title: string, deliverables: readonly string[]): Promise<void> { this.save(applyUpdatePhaseDetails(this.dataset, requirePerm(this.actor(), "schedule.manage", "編輯階段內容"), phaseId, title, deliverables)); }

  /**
   * Reorder project phases in Demo Mode.
   * @param orderedPhaseIds Phase IDs in desired order.
   */
  async reorderPhases(orderedPhaseIds: readonly string[]): Promise<void> { this.save(applyReorderPhases(this.dataset, requirePerm(this.actor(), "schedule.manage", "調整階段排序"), orderedPhaseIds)); }

  /**
   * Batch-import an AI-structured publish bundle in Demo Mode.
   * @param payload Validated PublishBundlePayload.
   * @returns Imported counts summary.
   */
  async importPublishBundle(payload: PublishBundlePayload): Promise<PublishBundleResult> { const res = applyPublishBundle(this.dataset, this.requireActor(), payload); this.save(res.next); return res.result; }

  /**
   * Create a milestone or advisor meeting on the schedule.
   * @param input Event creation payload.
   * @returns Created ScheduleEvent.
   */
  async createScheduleEvent(input: CreateEventInput): Promise<ScheduleEvent> { const res = applyCreateEvent(this.dataset, requirePerm(this.actor(), "schedule.manage", "管理行程與 Meeting"), input); this.save(res.next); return res.event; }
  async updateScheduleEvent(eventId: string, patch: Partial<Omit<ScheduleEvent, "id">>): Promise<void> { this.save(applyEditScheduleEvent(this.dataset, requirePerm(this.actor(), "schedule.manage", "編輯行程事件"), eventId, patch)); }
  async deleteScheduleEvent(eventId: string): Promise<void> { this.save(applyDeleteEvent(this.dataset, requirePerm(this.actor(), "schedule.manage", "刪除行程事件"), eventId)); }

  /**
   * Toggle a pre-meeting checklist item inside a schedule event.
   * @param eventId Target event ID.
   * @param itemId Checklist item ID.
   */
  async toggleEventChecklistItem(eventId: string, itemId: string): Promise<void> { this.save(applyUpdateScheduleEvent(this.dataset, this.requireActor(), eventId, { itemId })); }

  /**
   * Save advisor feedback notes on a schedule event.
   * @param eventId Target event ID.
   * @param feedback Advisor feedback text.
   */
  async updateEventFeedback(eventId: string, feedback: string): Promise<void> { this.save(applyUpdateScheduleEvent(this.dataset, requirePerm(this.actor(), "schedule.manage", "更新 Meeting 回饋"), eventId, { feedback })); }

  /**
   * Create a Team or Advisor meeting note.
   * @param input Meeting note fields.
   * @returns Created MeetingNote.
   */
  async createMeetingNote(input: CreateMeetingInput): Promise<MeetingNote> { const res = applyCreateMeeting(this.dataset, requirePerm(this.actor(), "meetings.manage", "建立會議紀錄"), input); this.save(res.next); return res.note; }

  /**
   * Convert a meeting action item into a real To-do task.
   * @param meetingId Meeting note ID.
   * @param actionItemId Action item ID.
   * @returns Created Task.
   */
  async convertActionItemToTask(meetingId: string, actionItemId: string): Promise<Task> {
    const note = this.dataset.meeting_notes.find((m) => m.id === meetingId);
    const item = note?.action_items.find((a) => a.id === actionItemId);
    if (!note || !item) throw new Error("找不到會議待辦項目。");
    const created = await this.createTask({ title: item.title, description: `轉自會議「${note.title}」`, assignees: item.assignee_email ? [item.assignee_email] : [], due_date: item.due_date, tags: [note.meeting_type === "advisor" ? "老師交代" : "會議待辦"] });
    const meeting_notes = this.dataset.meeting_notes.map((m) => (m.id !== meetingId ? m : { ...m, action_items: m.action_items.map((a) => (a.id === actionItemId ? { ...a, converted_task_id: created.id } : a)) }));
    this.save({ ...this.dataset, meeting_notes });
    return created;
  }

  /**
   * Create a cross-task discussion thread.
   * @param title Topic title.
   * @param items Decision items list.
   * @param phaseId Optional linked project phase ID.
   * @returns Created Discussion.
   */
  async createDiscussion(title: string, items: readonly string[], phaseId: string | null = null): Promise<Discussion> {
    const res = applyCreateDiscussion(this.dataset, this.requireActor(), title, items, phaseId);
    this.save(res.next);
    return res.disc;
  }

  /**
   * Append a reply to a discussion thread.
   * @param discussionId Target discussion ID.
   * @param body Reply text.
   */
  async addDiscussionReply(discussionId: string, body: string): Promise<void> { this.save(applyUpdateDiscussion(this.dataset, this.requireActor(), discussionId, body)); }

  /**
   * Toggle discussion status between open and resolved.
   * @param discussionId Target discussion ID.
   */
  async toggleDiscussionStatus(discussionId: string): Promise<void> { this.save(applyUpdateDiscussion(this.dataset, this.requireActor(), discussionId, null)); }

  /**
   * Convert a discussion item into a tracked task.
   * @param discussionId Source discussion ID.
   * @param itemText Decision text to convert.
   * @returns Created Task.
   */
  async convertDiscussionToTask(discussionId: string, itemText: string): Promise<Task> {
    const task = await this.createTask({ title: itemText, description: `轉自討論區 (${discussionId})`, tags: ["討論轉任務"] });
    const discussions = this.dataset.discussions.map((d) => (d.id === discussionId ? { ...d, converted_task_ids: [...d.converted_task_ids, task.id] } : d));
    this.save({ ...this.dataset, discussions });
    return task;
  }

  /**
   * Publish a team announcement.
   * @param input Announcement content.
   * @returns Created Announcement.
   */
  async createAnnouncement(input: CreateAnnouncementInput): Promise<Announcement> {
    const res = applyCreateAnnouncement(this.dataset, requirePerm(this.actor(), "announcements.create", "發佈公告"), input);
    this.save(res.next);
    return res.ann;
  }

  /**
   * Pin or unpin an existing announcement.
   * @param announcementId Announcement ID.
   */
  async togglePinAnnouncement(announcementId: string): Promise<void> { this.save(applyModifyAnnouncement(this.dataset, this.actor(), announcementId, "pin")); }

  /**
   * Delete an announcement.
   * @param announcementId Announcement ID.
   */
  async deleteAnnouncement(announcementId: string): Promise<void> { this.save(applyModifyAnnouncement(this.dataset, this.actor(), announcementId, "delete")); }

  /**
   * Add a Drive/GitHub resource entry.
   * @param input Resource metadata.
   * @returns Created ResourceItem.
   */
  async createResource(input: CreateResourceInput): Promise<ResourceItem> {
    const res = applyCreateResource(this.dataset, requirePerm(this.actor(), "resources.manage", "管理 Drive 資源"), input);
    this.save(res.next);
    return res.item;
  }

  /**
   * Delete a resource link.
   * @param resourceId Resource ID.
   */
  async deleteResource(resourceId: string): Promise<void> { this.save(applyDeleteResource(this.dataset, requirePerm(this.actor(), "resources.manage", "刪除 Drive 資源"), resourceId)); }

  /**
   * Update resource description/comment or category in Demo mode.
   * @param resourceId Resource ID.
   * @param patch Updated description or category.
   */
  async updateResource(resourceId: string, patch: { readonly description?: string; readonly category?: ResourceItem["category"] }): Promise<void> { this.save(applyUpdateResource(this.dataset, requirePerm(this.actor(), "resources.manage", "更新資源備註"), resourceId, patch)); }

  /**
   * Create a PDF highlight or note annotation in Demo mode.
   * @param input Annotation payload.
   * @returns Created ResourceAnnotation record.
   */
  async createResourceAnnotation(input: CreateResourceAnnotationInput): Promise<HubDataset["resource_annotations"][number]> {
    const actor = this.requireActor();
    const now = new Date().toISOString();
    const item: HubDataset["resource_annotations"][number] = {
      id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      resource_id: input.resource_id,
      page_number: Math.max(1, Math.floor(input.page_number)),
      kind: input.kind,
      color: input.color,
      quote: (input.quote ?? "").trim(),
      note: (input.note ?? "").trim(),
      rects: input.rects ? [...input.rects] : [],
      author_email: actor.email,
      author_name: actor.display_name || actor.nickname || actor.email,
      created_at: now,
      updated_at: now,
    };
    this.save({
      ...this.dataset,
      resource_annotations: [...(this.dataset.resource_annotations ?? []), item],
    });
    return item;
  }

  /**
   * Update a PDF annotation's note or highlight color in Demo mode.
   * @param annotationId Target annotation ID.
   * @param patch Updated note or color fields.
   */
  async updateResourceAnnotation(annotationId: string, patch: UpdateResourceAnnotationInput): Promise<void> {
    this.requireActor();
    const now = new Date().toISOString();
    this.save({
      ...this.dataset,
      resource_annotations: (this.dataset.resource_annotations ?? []).map((ann) =>
        ann.id === annotationId
          ? { ...ann, color: patch.color ?? ann.color, quote: patch.quote ?? ann.quote, note: patch.note ?? ann.note, updated_at: now }
          : ann,
      ),
    });
  }

  /**
   * Delete a PDF annotation in Demo mode.
   * @param annotationId Target annotation ID.
   */
  async deleteResourceAnnotation(annotationId: string): Promise<void> {
    this.requireActor();
    this.save({
      ...this.dataset,
      resource_annotations: (this.dataset.resource_annotations ?? []).filter((ann) => ann.id !== annotationId),
    });
  }

  /**
   * Restore a soft-deleted task, announcement, or resource back into active views.
   * @param entity Target entity collection.
   * @param id Target record ID.
   */
  async restoreArchivedItem(entity: "tasks" | "announcements" | "resources", id: string): Promise<void> { this.save(applyRestoreArchivedItem(this.dataset, this.requireActor(), entity, id)); }

  /**
   * Record member read acknowledgement on an announcement or meeting note.
   * @param entity Target collection.
   * @param id Record ID.
   */
  async acknowledgeItem(entity: "announcements" | "meeting_notes", id: string): Promise<void> { this.save(applyAcknowledgeItem(this.dataset, this.requireActor(), entity, id)); }

  /**
   * Submit advisor/admin review decision on a phase or meeting note.
   * @param entity Target collection.
   * @param id Record ID.
   * @param status Review verdict.
   * @param note Review comment.
   */
  async submitAdvisorReview(entity: "phases" | "meeting_notes", id: string, status: "approved" | "changes_requested", note: string): Promise<void> { this.save(applyAdvisorReview(this.dataset, this.requireActor(), entity, id, status, note)); }

  /**
   * Subscribe to cross-tab storage updates in Demo Mode.
   * @param onChange Callback invoked when local storage changes.
   * @returns Cleanup unsubscribe callback.
   */
  subscribeChanges(onChange: () => void): () => void {
    if (typeof window === "undefined") return () => {};
    /**
     * Reload local demo dataset when another browser tab writes to localStorage.
     * @param e Browser storage change event.
     */
    const onStorage = (e: StorageEvent) => { if (e.key === DATA_KEY) { this.dataset = this.loadOrInitDataset(); onChange(); } };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }

  /**
   * Add a whitelisted email & profile.
   * @param entry Whitelist entry fields.
   */
  async addWhitelistEntry(entry: Omit<AllowedEmail, "student_id"> & { student_id?: string }): Promise<void> { this.save(applyAddWhitelist(this.dataset, requirePerm(this.actor(), "team.manage_permissions", "管理白名單"), entry)); }

  /**
   * Update whitelisted email entry.
   * @param email Target email address.
   * @param patch Fields to update.
   */
  async updateWhitelistEntry(email: string, patch: Partial<AllowedEmail>): Promise<void> { this.save(applyUpdateWhitelist(this.dataset, requirePerm(this.actor(), "team.manage_permissions", "修改白名單"), email, patch)); }

  /**
   * Update a role template's default 14-permission map.
   * @param role Target role.
   * @param permissions Full PermissionMap.
   * @returns Updated RoleTemplate.
   */
  async updateRoleTemplate(role: RoleType, permissions: PermissionMap): Promise<RoleTemplate> {
    const res = applyUpdateRoleTemplate(this.dataset, requirePerm(this.actor(), "team.manage_permissions", "編輯角色模板"), role, permissions);
    this.save(res.next);
    return res.updated;
  }

  /**
   * Update individual member dynamic permissions.
   * @param email Member email.
   * @param patch Partial permission toggles.
   */
  async updateMemberPermissions(email: string, patch: Partial<PermissionMap>): Promise<void> {
    this.save(applyUpdateMemberPerms(this.dataset, requirePerm(this.actor(), "team.manage_permissions", "編輯組員動態權限"), email, patch));
  }

  /**
   * Persist Email automation rules.
   * @param patch Partial email automation fields.
   */
  async updateEmailAutomation(patch: Partial<EmailAutomationSettings>): Promise<void> {
    this.save(applyAutomationPatch(this.dataset, requirePerm(this.actor(), "settings.manage", "更新自動 Email 設定"), patch, null));
  }

  /**
   * Persist Daily/Weekly report automation settings.
   * @param patch Partial report automation fields.
   */
  async updateReportAutomation(patch: Partial<ReportAutomationSettings>): Promise<void> {
    this.save(applyAutomationPatch(this.dataset, requirePerm(this.actor(), "settings.manage", "更新日/週報自動化設定"), null, patch));
  }

  /**
   * Persist project metadata and external links.
   * @param patch Partial project settings fields.
   */
  async updateProjectSettings(patch: Partial<ProjectSettings>): Promise<void> { this.save(applyProjectSettingsPatch(this.dataset, requirePerm(this.actor(), "settings.manage", "更新專案設定"), patch)); }

  /**
   * Persist greeting templates and daily quote pool.
   * @param greetings Greeting templates.
   * @param quotes Daily quotes configuration.
   */
  async updateGreetingsAndQuotes(greetings: GreetingTemplates, quotes: DailyQuotesConfig): Promise<void> { this.save(applyProjectSettingsPatch(this.dataset, requirePerm(this.actor(), "settings.manage", "更新問候語"), { greeting_templates: greetings, daily_quotes: quotes })); }

  /**
   * Run due reminder scan and enqueue Outbox items.
   * @param todayDate Optional YYYY-MM-DD override.
   * @returns Queued reminder count.
   */
  async runDueReminderScan(todayDate = new Date().toISOString().slice(0, 10)): Promise<number> {
    const res = applyDueScan(this.dataset, this.actor() ?? this.dataset.member_profiles[0], todayDate);
    if (res.count) this.save(res.next);
    return res.count;
  }

  /**
   * Generate, archive, and queue email preview for Daily/Weekly report.
   * @param reportType Report type.
   * @param todayDate Optional YYYY-MM-DD reference date.
   * @returns Archived report entry.
   */
  async generateAndArchiveReport(reportType: "daily" | "weekly", todayDate = new Date().toISOString().slice(0, 10)): Promise<WeeklyReportArchive> {
    const res = applyArchiveReport(this.dataset, this.actor() ?? this.dataset.member_profiles[0], reportType, todayDate);
    this.save(res.next);
    return res.archive;
  }

  /**
   * Save personal NotebookLM Studio theme preferences.
   * @param patch Partial UserPreferences fields.
   * @returns Updated UserPreferences.
   */
  async updateUserPreferences(patch: Partial<UserPreferences>): Promise<UserPreferences> {
    const email = this.actor()?.email ?? "guest";
    const updated: UserPreferences = { ...(this.dataset.user_preferences[email] ?? DEFAULT_USER_PREFS), ...patch };
    this.save({ ...this.dataset, user_preferences: { ...this.dataset.user_preferences, [email]: updated } });
    return updated;
  }

  /**
   * Export complete dataset as formatted JSON.
   * @returns JSON string.
   */
  async exportDatasetJson(): Promise<string> { return JSON.stringify(this.dataset, null, 2); }

  /**
   * Import and migrate a JSON backup payload.
   * @param jsonText Uploaded JSON backup string.
   * @returns Migrated HubDataset.
   */
  async importDatasetJson(jsonText: string): Promise<HubDataset> {
    const actor = requirePerm(this.actor(), "settings.manage", "匯入資料備份");
    const migrated = migrateHubDataset(validateImportPayload(jsonText), this.defaults);
    return this.save(appendAudit(migrated, actor, { module: "settings", action: "update", target_id: "backup_import", target_title: "JSON 匯入", before_data: null, after_data: { task_count: migrated.tasks.length }, summary: "匯入並套用完整 JSON 專案備份" }));
  }

  /**
   * Reset Demo storage back to seed baseline.
   * @returns Fresh HubDataset.
   */
  async resetDemoDataset(): Promise<HubDataset> { return this.save(this.defaults); }
}
