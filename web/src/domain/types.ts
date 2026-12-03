/**
 * @file Domain type definitions matching all 15 Supabase PostgreSQL tables and UI state.
 */

export type RoleType = "admin" | "member" | "advisor";
export type TaskStatus = "todo" | "in_progress" | "review" | "done";
export type TaskPriority = "high" | "medium" | "low";
export type EventType = "milestone" | "advisor_meeting" | "task_deadline";
export type MeetingType = "team" | "advisor";
export type ResourceCategory = "slides" | "docs" | "sheets" | "pdf" | "github" | "other";
export type PaletteName = "forest" | "sage" | "espresso" | "clay" | "indigo" | "paper";
export type ThemeMode = "light" | "dark" | "auto";
export type VisualStyle = "flow" | "editorial" | "practice" | "lab";
export type HolidayEffectId =
  | "auto"
  | "off"
  | "christmas"
  | "finals"
  | "new_year"
  | "lunar_new_year"
  | "lantern"
  | "spring_break"
  | "finale";

export type PermissionKey =
  | "tasks.create"
  | "tasks.edit_own"
  | "tasks.edit_any"
  | "tasks.delete"
  | "tasks.assign"
  | "announcements.create"
  | "announcements.pin_or_delete_any"
  | "schedule.manage"
  | "meetings.manage"
  | "resources.manage"
  | "audit.view_all"
  | "audit.export"
  | "team.manage_permissions"
  | "settings.manage";

export type PermissionMap = Record<PermissionKey, boolean>;

export type ReportSectionKey =
  | "weekly_todos"
  | "phase_progress"
  | "weekly_completed"
  | "blocked_and_overdue"
  | "member_contributions"
  | "next_advisor_meeting"
  | "daily_quote";

export interface GreetingTemplates {
  readonly morning: string;
  readonly afternoon: string;
  readonly evening: string;
}

export interface DailyQuotesConfig {
  readonly enabled: boolean;
  readonly date_specials: Record<string, string>;
  readonly pool: readonly string[];
}

export interface ProjectSettings {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly english_title: string;
  readonly department: string;
  readonly advisor_name: string;
  readonly advisor_email: string;
  readonly project_start_date: string;
  readonly project_end_date: string;
  readonly report_due_date: string;
  readonly drive_root_url: string;
  readonly gas_bridge_url: string;
  readonly gas_bridge_token: string;
  readonly google_calendar_embed_url: string;
  readonly greeting_templates: GreetingTemplates;
  readonly daily_quotes: DailyQuotesConfig;
}

export interface AllowedEmail {
  readonly email: string;
  readonly student_id: string;
  readonly display_name: string;
  readonly nickname: string;
  readonly default_role: RoleType;
  readonly responsibility: string;
  readonly is_active: boolean;
}

export interface MemberProfile {
  readonly email: string;
  readonly display_name: string;
  readonly nickname: string;
  readonly role: RoleType;
  readonly responsibility: string;
  readonly permissions: PermissionMap;
  readonly is_active: boolean;
}

export interface RoleTemplate {
  readonly role: RoleType;
  readonly label: string;
  readonly permissions: PermissionMap;
}

export interface PhaseChecklistItem {
  readonly id: string;
  readonly title: string;
  readonly owner_email: string;
  readonly completed: boolean;
  readonly completed_by: string | null;
  readonly completed_at: string | null;
  readonly order_index?: number;
}

export interface Phase {
  readonly id: string;
  readonly order: number;
  readonly title: string;
  readonly start_date: string;
  readonly end_date: string;
  readonly deliverables: readonly string[];
  readonly blocked: boolean;
  readonly blocked_reason: string;
  readonly started_early: boolean;
  readonly started_by: string | null;
  readonly started_at: string | null;
  readonly advisor_review_status?: "pending" | "approved" | "changes_requested";
  readonly advisor_review_note?: string;
  readonly checklist: readonly PhaseChecklistItem[];
}

export interface SubtaskItem {
  readonly id: string;
  readonly title: string;
  readonly done: boolean;
}

export interface Task {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly status: TaskStatus;
  readonly priority: TaskPriority;
  readonly assignees: readonly string[];
  readonly tags: readonly string[];
  readonly due_date: string | null;
  readonly phase_id: string | null;
  readonly subtasks: readonly SubtaskItem[];
  readonly drive_links: readonly string[];
  readonly blocked: boolean;
  readonly blocked_reason: string;
  readonly blocked_by_task_ids?: readonly string[];
  readonly expected_updated_at?: string;
  readonly created_by: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly archived_at?: string | null;
  readonly archived_by?: string | null;
}

export interface TaskComment {
  readonly id: string;
  readonly task_id: string;
  readonly author_email: string;
  readonly author_name: string;
  readonly body: string;
  readonly mentions: readonly string[];
  readonly attachment_url: string;
  readonly created_at: string;
}

export interface DiscussionReply {
  readonly id: string;
  readonly author_email: string;
  readonly author_name: string;
  readonly body: string;
  readonly created_at: string;
}

export interface Discussion {
  readonly id: string;
  readonly title: string;
  readonly author_email: string;
  readonly status: "open" | "resolved";
  readonly items: readonly string[];
  readonly replies: readonly DiscussionReply[];
  readonly converted_task_ids: readonly string[];
  readonly created_at: string;
  readonly phase_id?: string | null;
  readonly resolved_by?: string | null;
  readonly resolved_at?: string | null;
}

export interface EventChecklistItem {
  readonly id: string;
  readonly title: string;
  readonly done: boolean;
}

export interface ScheduleEvent {
  readonly id: string;
  readonly event_type: EventType;
  readonly event_type_label?: string;
  readonly title: string;
  readonly start_at: string;
  readonly end_at: string;
  readonly location_or_meet: string;
  readonly agenda: string;
  readonly feedback: string;
  readonly checklist: readonly EventChecklistItem[];
  readonly status: "upcoming" | "completed";
}

export interface MeetingActionItem {
  readonly id: string;
  readonly title: string;
  readonly assignee_email: string;
  readonly due_date: string | null;
  readonly converted_task_id: string | null;
}

export interface MeetingNote {
  readonly id: string;
  readonly meeting_type: MeetingType;
  readonly title: string;
  readonly meeting_date: string;
  readonly attendees: readonly string[];
  readonly summary: string;
  readonly advisor_feedback: string;
  readonly related_event_id: string | null;
  readonly action_items: readonly MeetingActionItem[];
  readonly acknowledged_by?: readonly string[];
  readonly advisor_review_status?: "pending" | "approved" | "changes_requested";
  readonly advisor_review_note?: string;
  readonly created_by: string;
  readonly created_at: string;
}

export interface Announcement {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly category: string;
  readonly is_pinned: boolean;
  readonly acknowledged_by?: readonly string[];
  readonly author_email: string;
  readonly author_name: string;
  readonly created_at: string;
  readonly archived_at?: string | null;
  readonly archived_by?: string | null;
}

export interface ResourceItem {
  readonly id: string;
  readonly title: string;
  readonly category: ResourceCategory;
  readonly url: string;
  readonly description: string;
  readonly source: "manual" | "gas_drive" | "github";
  readonly added_by: string;
  readonly updated_at: string;
  readonly archived_at?: string | null;
  readonly archived_by?: string | null;
}

export type AnnotationColor = "yellow" | "mint" | "sky" | "rose";

export interface NormalizedRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface ResourceAnnotation {
  readonly id: string;
  readonly resource_id: string;
  readonly page_number: number;
  readonly kind: "highlight" | "note";
  readonly color: AnnotationColor;
  readonly quote: string;
  readonly note: string;
  readonly rects: readonly NormalizedRect[];
  readonly author_email: string;
  readonly author_name: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface AuditLogEntry {
  readonly id: string;
  readonly created_at: string;
  readonly actor_email: string;
  readonly actor_name: string;
  readonly module: string;
  readonly action: string;
  readonly target_id: string;
  readonly target_title: string;
  readonly before_data: Record<string, unknown> | null;
  readonly after_data: Record<string, unknown> | null;
  readonly summary: string;
}

export interface EmailAutomationSettings {
  readonly enabled: boolean;
  readonly sender_name: string;
  readonly notify_on_task_assign: boolean;
  readonly notify_on_status_change: boolean;
  readonly notify_on_pinned_announcement: boolean;
  readonly notify_before_advisor_meeting: boolean;
  readonly notify_on_due_reminder: boolean;
  readonly due_reminder_days: readonly number[];
  readonly scan_time_local: string;
  readonly timezone: string;
  readonly subject_prefix: string;
  readonly template_body: string;
}

export interface ReportScheduleConfig {
  readonly enabled: boolean;
  readonly time_local: string;
  readonly day_of_week?: number;
  readonly recipient_mode: "all_members" | "members_and_advisor" | "admin_review_first";
  readonly sections: readonly ReportSectionKey[];
}

export interface ReportAutomationSettings {
  readonly daily_digest: ReportScheduleConfig;
  readonly weekly_report: ReportScheduleConfig;
}

export interface EmailOutboxItem {
  readonly id: string;
  readonly created_at: string;
  readonly trigger_type: string;
  readonly recipients: readonly string[];
  readonly subject: string;
  readonly body: string;
  readonly status: "queued_demo" | "sent_demo" | "sent" | "failed";
}

export interface WeeklyReportArchive {
  readonly id: string;
  readonly report_type: "daily" | "weekly";
  readonly period_label: string;
  readonly created_at: string;
  readonly markdown: string;
}

export interface CustomPalette {
  readonly id: string;
  readonly name: string;
  readonly colors: readonly [string, string, string, string];
}

export interface UserPreferences {
  readonly palette: PaletteName;
  readonly mode: ThemeMode;
  readonly style: VisualStyle;
  readonly glass: boolean;
  readonly dock_expanded: boolean;
  readonly side_pct: number;
  readonly read_notification_ids?: readonly string[];
  readonly onboarding_dismissed?: boolean;
  readonly avatar_id?: string;
  readonly zh_font?: string;
  readonly en_font?: string;
  readonly font_scale?: "sm" | "md" | "lg" | "xl";
  readonly holiday_effect?: HolidayEffectId;
  readonly custom_palettes?: readonly CustomPalette[];
  readonly active_custom_palette_id?: string;
}

export interface HubDataset {
  readonly schema_version: number;
  readonly project_settings: ProjectSettings;
  readonly allowed_emails: readonly AllowedEmail[];
  readonly member_profiles: readonly MemberProfile[];
  readonly role_templates: readonly RoleTemplate[];
  readonly phases: readonly Phase[];
  readonly tasks: readonly Task[];
  readonly task_comments: readonly TaskComment[];
  readonly discussions: readonly Discussion[];
  readonly schedule_events: readonly ScheduleEvent[];
  readonly meeting_notes: readonly MeetingNote[];
  readonly announcements: readonly Announcement[];
  readonly resources: readonly ResourceItem[];
  readonly resource_annotations: readonly ResourceAnnotation[];
  readonly audit_logs: readonly AuditLogEntry[];
  readonly email_automation_settings: EmailAutomationSettings;
  readonly report_automation_settings: ReportAutomationSettings;
  readonly email_outbox: readonly EmailOutboxItem[];
  readonly weekly_reports: readonly WeeklyReportArchive[];
  readonly user_preferences: Record<string, UserPreferences>;
}

export interface AuthSession {
  readonly user: MemberProfile;
  readonly mode: "demo" | "live";
  readonly auth_method: "demo_switch" | "password" | "magic_link";
}
