/**
 * @file Repository abstraction and input DTOs shared by Demo Mode and Supabase Live Mode.
 */
import type { PublishBundlePayload, PublishBundleResult } from "../domain/publishBundle.ts";
import type {
  AllowedEmail,
  AnnotationColor,
  Announcement,
  AuthSession,
  DailyQuotesConfig,
  Discussion,
  EmailAutomationSettings,
  EventChecklistItem,
  EventType,
  GreetingTemplates,
  HubDataset,
  MeetingActionItem,
  MeetingNote,
  MeetingType,
  NormalizedRect,
  PermissionMap,
  ProjectSettings,
  ReportAutomationSettings,
  ResourceAnnotation,
  ResourceCategory,
  ResourceItem,
  RoleTemplate,
  RoleType,
  ScheduleEvent,
  Task,
  TaskComment,
  TaskPriority,
  TaskStatus,
  UserPreferences,
  WeeklyReportArchive,
} from "../domain/types.ts";
import type { RealtimeChange } from "./realtimeMerge.ts";

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface LoginInput {
  readonly email: string;
  readonly password?: string;
  readonly method?: "demo_switch" | "password" | "magic_link" | "signup" | "reset_password";
}

export interface CreateTaskInput {
  readonly title: string;
  readonly description?: string;
  readonly status?: TaskStatus;
  readonly priority?: TaskPriority;
  readonly assignees?: readonly string[];
  readonly tags?: readonly string[];
  readonly due_date?: string | null;
  readonly phase_id?: string | null;
  readonly drive_links?: readonly string[];
  readonly blocked_by_task_ids?: readonly string[];
}

export interface CreateEventInput {
  readonly event_type: EventType;
  readonly event_type_label?: string;
  readonly title: string;
  readonly start_at: string;
  readonly end_at: string;
  readonly location_or_meet: string;
  readonly agenda?: string;
  readonly checklist?: readonly EventChecklistItem[];
}

export interface CreateMeetingInput {
  readonly meeting_type: MeetingType;
  readonly title: string;
  readonly meeting_date: string;
  readonly attendees: readonly string[];
  readonly summary: string;
  readonly advisor_feedback?: string;
  readonly related_event_id?: string | null;
  readonly action_items?: readonly Omit<MeetingActionItem, "converted_task_id">[];
}

export interface CreateAnnouncementInput {
  readonly title: string;
  readonly body: string;
  readonly category: string;
  readonly is_pinned?: boolean;
}

export interface CreateResourceInput {
  readonly title: string;
  readonly category?: ResourceCategory;
  readonly url: string;
  readonly description?: string;
  readonly source?: "manual" | "gas_drive" | "github";
}

export interface CreateResourceAnnotationInput {
  readonly resource_id: string;
  readonly page_number: number;
  readonly kind: "highlight" | "note";
  readonly color: AnnotationColor;
  readonly quote?: string;
  readonly note?: string;
  readonly rects?: readonly NormalizedRect[];
}

export interface UpdateResourceAnnotationInput {
  readonly color?: AnnotationColor;
  readonly quote?: string;
  readonly note?: string;
}

export interface HubRepository {
  readonly mode: "demo" | "live";
  getClient?: () => unknown;
  refreshTable?: (table: string, current: HubDataset) => Promise<HubDataset>;
  getSession: () => Promise<AuthSession | null>;
  login: (input: LoginInput) => Promise<AuthSession>;
  logout: () => Promise<void>;
  getDataset: () => Promise<HubDataset>;
  createTask: (input: CreateTaskInput) => Promise<Task>;
  updateTask: (taskId: string, patch: Partial<Task>) => Promise<Task>;
  deleteTask: (taskId: string) => Promise<void>;
  addTaskComment: (taskId: string, body: string, attachmentUrl?: string) => Promise<TaskComment>;
  togglePhaseChecklistItem: (phaseId: string, itemId: string) => Promise<void>;
  addPhaseChecklistItem: (phaseId: string, title: string) => Promise<void>;
  updatePhaseChecklistItem: (phaseId: string, itemId: string, title: string) => Promise<void>;
  deletePhaseChecklistItem: (phaseId: string, itemId: string) => Promise<void>;
  reorderPhaseChecklist: (phaseId: string, orderedItemIds: readonly string[]) => Promise<void>;
  togglePhaseBlocked: (phaseId: string, blocked: boolean, reason: string) => Promise<void>;
  togglePhaseEarlyStart: (phaseId: string, started: boolean) => Promise<void>;
  updatePhaseDates: (phaseId: string, startDate: string, endDate: string) => Promise<void>;
  updatePhaseDetails: (phaseId: string, title: string, deliverables: readonly string[]) => Promise<void>;
  reorderPhases: (orderedPhaseIds: readonly string[]) => Promise<void>;
  importPublishBundle: (payload: PublishBundlePayload) => Promise<PublishBundleResult>;
  createScheduleEvent: (input: CreateEventInput) => Promise<ScheduleEvent>;
  updateScheduleEvent: (eventId: string, patch: Partial<Omit<ScheduleEvent, "id">>) => Promise<void>;
  deleteScheduleEvent: (eventId: string) => Promise<void>;
  toggleEventChecklistItem: (eventId: string, itemId: string) => Promise<void>;
  updateEventFeedback: (eventId: string, feedback: string) => Promise<void>;
  createMeetingNote: (input: CreateMeetingInput) => Promise<MeetingNote>;
  convertActionItemToTask: (meetingId: string, actionItemId: string) => Promise<Task>;
  createDiscussion: (title: string, items: readonly string[], phaseId?: string | null) => Promise<Discussion>;
  addDiscussionReply: (discussionId: string, body: string) => Promise<void>;
  toggleDiscussionStatus: (discussionId: string) => Promise<void>;
  convertDiscussionToTask: (discussionId: string, itemText: string) => Promise<Task>;
  createAnnouncement: (input: CreateAnnouncementInput) => Promise<Announcement>;
  togglePinAnnouncement: (announcementId: string) => Promise<void>;
  deleteAnnouncement: (announcementId: string) => Promise<void>;
  createResource: (input: CreateResourceInput) => Promise<ResourceItem>;
  updateResource: (resourceId: string, patch: { readonly title?: string; readonly url?: string; readonly description?: string; readonly category?: ResourceCategory }) => Promise<void>;
  deleteResource: (resourceId: string) => Promise<void>;
  createResourceAnnotation: (input: CreateResourceAnnotationInput) => Promise<ResourceAnnotation>;
  updateResourceAnnotation: (annotationId: string, patch: UpdateResourceAnnotationInput) => Promise<void>;
  deleteResourceAnnotation: (annotationId: string) => Promise<void>;
  restoreArchivedItem: (entity: "tasks" | "announcements" | "resources", id: string) => Promise<void>;
  acknowledgeItem: (entity: "announcements" | "meeting_notes", id: string) => Promise<void>;
  submitAdvisorReview: (entity: "phases" | "meeting_notes", id: string, status: "approved" | "changes_requested", note: string) => Promise<void>;
  /** Live Mode passes the changed table and, when available, the row payload for in-place merging. */
  subscribeChanges?: (onChange: (table?: string, change?: RealtimeChange) => void) => () => void;
  addWhitelistEntry: (entry: Omit<AllowedEmail, "student_id"> & { student_id?: string }) => Promise<void>;
  updateWhitelistEntry: (email: string, patch: Partial<AllowedEmail>) => Promise<void>;
  updateRoleTemplate: (role: RoleType, permissions: PermissionMap) => Promise<RoleTemplate>;
  updateMemberPermissions: (email: string, patch: Partial<PermissionMap>) => Promise<void>;
  updateEmailAutomation: (patch: Partial<EmailAutomationSettings>) => Promise<void>;
  updateReportAutomation: (patch: Partial<ReportAutomationSettings>) => Promise<void>;
  updateProjectSettings: (patch: Partial<ProjectSettings>) => Promise<void>;
  updateGreetingsAndQuotes: (greetings: GreetingTemplates, quotes: DailyQuotesConfig) => Promise<void>;
  runDueReminderScan: (todayDate?: string) => Promise<number>;
  generateAndArchiveReport: (reportType: "daily" | "weekly", todayDate?: string) => Promise<WeeklyReportArchive>;
  updateUserPreferences: (patch: Partial<UserPreferences>) => Promise<UserPreferences>;
  reconcileWorkLinks: () => Promise<{ readonly meetings: number; readonly discussions: number; readonly checklists: number }>;
  updatePassword: (newPassword: string) => Promise<void>;
  subscribeAuthRecovery?: (onRecovery: () => void) => () => void;
  exportDatasetJson: () => Promise<string>;
  importDatasetJson: (jsonText: string) => Promise<HubDataset>;
  resetDemoDataset: () => Promise<HubDataset>;
}
