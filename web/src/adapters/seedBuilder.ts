/**
 * @file Seed dataset builder transforming seed/project-seed.json into a ready-to-use Demo HubDataset.
 */
import { createLogger } from "../config/logger.ts";
import { buildDefaultPhaseDiscussions } from "../domain/phaseDiscussions.ts";
import { DEFAULT_ROLE_TEMPLATES, resolveRolePermissions } from "../domain/permissions.ts";
import { buildProgressReportMarkdown } from "../domain/reports.ts";
import type {
  AllowedEmail,
  Discussion,
  EmailAutomationSettings,
  HubDataset,
  MemberProfile,
  Phase,
  ProjectSettings,
  ReportAutomationSettings,
  ScheduleEvent,
  UserPreferences,
} from "../domain/types.ts";
import {
  buildDemoAuditLogs,
  DEMO_ANNOUNCEMENTS_FIXTURE,
  DEMO_COMMENTS_FIXTURE,
  DEMO_MEETINGS_FIXTURE,
  DEMO_RESOURCES_FIXTURE,
  DEMO_TASKS_FIXTURE,
} from "./demoFixtures.ts";

const logger = createLogger("adapters/seedBuilder");

export const DEFAULT_USER_PREFS: UserPreferences = Object.freeze({
  palette: "forest",
  mode: "light",
  style: "flow",
  glass: false,
  dock_expanded: false,
  side_pct: 36,
  read_notification_ids: [],
  onboarding_dismissed: false,
});

/**
 * Convert raw allowed_emails rows from seed JSON into typed AllowedEmail entries.
 * @param rawList Raw array from seed/project-seed.json.
 * @returns Normalized whitelist entries including advisor slot when missing.
 */
function buildAllowedEmails(rawList: readonly Record<string, unknown>[]): AllowedEmail[] {
  const list: AllowedEmail[] = rawList.map((row) => ({
    email: String(row.email || ""),
    student_id: String(row.student_id || ""),
    display_name: String(row.display_name || ""),
    nickname: String(row.nickname || ""),
    default_role: (row.default_role as AllowedEmail["default_role"]) || "member",
    responsibility: String(row.responsibility || ""),
    is_active: row.is_active !== false,
  }));
  if (!list.some((item) => item.default_role === "advisor")) {
    list.push({
      email: "advisor@example.edu",
      student_id: "ADVISOR",
      display_name: "黃老師",
      nickname: "王老師",
      default_role: "advisor",
      responsibility: "專題指導老師（審閱進度、提示詞與倫理規範）",
      is_active: true,
    });
  }
  return list;
}

/**
 * Normalize raw `project_settings` block from `seed/project-seed.json`.
 * @param rawProject Raw JSON object.
 * @returns Typed ProjectSettings.
 */
function parseProjectSettings(rawProject: Record<string, unknown>): ProjectSettings {
  return {
    id: "singleton",
    title: String(rawProject.title || "腦中的小怪獸製造所"),
    subtitle: String(rawProject.subtitle || ""),
    english_title: String(rawProject.english_title || ""),
    department: String(rawProject.department || "國立東華大學諮商與臨床心理學系"),
    advisor_name: String(rawProject.advisor_name || "黃老師"),
    advisor_email: String(rawProject.advisor_email || "advisor@example.edu"),
    project_start_date: String(rawProject.project_start_date || "2026-09-01"),
    project_end_date: String(rawProject.project_end_date || "2027-06-05"),
    report_due_date: String(rawProject.report_due_date || "2027-04-30"),
    drive_root_url: String(rawProject.drive_root_url || "https://drive.google.com/drive/folders/demo-monster-factory"),
    gas_bridge_url: String(rawProject.gas_bridge_url || ""),
    gas_bridge_token: "",
    google_calendar_embed_url: String(rawProject.google_calendar_embed_url || ""),
    greeting_templates: rawProject.greeting_templates as ProjectSettings["greeting_templates"],
    daily_quotes: rawProject.daily_quotes as ProjectSettings["daily_quotes"],
  };
}

/**
 * Build default email automation configuration.
 * @returns EmailAutomationSettings defaults.
 */
function buildDefaultEmailAutomation(): EmailAutomationSettings {
  return {
    enabled: true,
    sender_name: "小怪獸專題協作中心",
    notify_on_task_assign: true,
    notify_on_status_change: false,
    notify_on_pinned_announcement: true,
    notify_before_advisor_meeting: true,
    notify_on_due_reminder: true,
    due_reminder_days: [3, 1, 0],
    scan_time_local: "09:00",
    timezone: "Asia/Taipei",
    subject_prefix: "[腦中的小怪獸製造所]",
    template_body: "{{member_name}} 您好：任務「{{task_title}}」將於 {{due_date}} 到期，請登入工作區更新進度。",
  };
}

/**
 * Build default daily and weekly report automation configuration.
 * @returns ReportAutomationSettings defaults.
 */
function buildDefaultReportAutomation(): ReportAutomationSettings {
  return {
    daily_digest: {
      enabled: true, time_local: "21:00", recipient_mode: "all_members",
      sections: ["weekly_todos", "blocked_and_overdue", "daily_quote"],
    },
    weekly_report: {
      enabled: true, time_local: "09:00", day_of_week: 5, recipient_mode: "members_and_advisor",
      sections: [
        "weekly_todos", "phase_progress", "weekly_completed",
        "blocked_and_overdue", "member_contributions", "next_advisor_meeting", "daily_quote",
      ],
    },
  };
}

/**
 * Map raw seed JSON arrays into typed phases, schedule events, and discussions.
 * @param rawSeed Parsed `seed/project-seed.json`.
 * @returns Normalized arrays for phases, events, and discussions.
 */
function parseSeedArrays(rawSeed: Record<string, unknown>): {
  readonly phases: Phase[];
  readonly events: ScheduleEvent[];
  readonly discussions: Discussion[];
} {
  const phases: Phase[] = ((rawSeed.phases as Record<string, unknown>[]) ?? []).map((p) => ({
    id: String(p.id), order: Number(p.order || 1), title: String(p.title),
    start_date: String(p.start_date), end_date: String(p.end_date),
    deliverables: (p.deliverables as string[]) ?? [], blocked: false, blocked_reason: "",
    started_early: Boolean(p.started_early),
    started_by: p.started_by ? String(p.started_by) : null,
    started_at: p.started_at ? String(p.started_at) : null,
    checklist: (p.checklist as Phase["checklist"]) ?? [],
  }));
  const events: ScheduleEvent[] = ((rawSeed.schedule_events as Record<string, unknown>[]) ?? []).map((e) => ({
    id: String(e.id), event_type: (e.event_type as ScheduleEvent["event_type"]) || "milestone",
    title: String(e.title), start_at: String(e.start_at), end_at: String(e.end_at || e.start_at),
    location_or_meet: String(e.location_or_meet || ""), agenda: String(e.agenda || ""),
    feedback: String(e.feedback || ""), checklist: (e.checklist as ScheduleEvent["checklist"]) ?? [],
    status: (e.status as ScheduleEvent["status"]) || "upcoming",
  }));
  const discussions: Discussion[] = ((rawSeed.discussions as Record<string, unknown>[]) ?? []).map((d) => ({
    id: String(d.id), title: String(d.title), author_email: String(d.author_email),
    status: (d.status as Discussion["status"]) || "open", items: (d.items as string[]) ?? [],
    replies: [{
      id: "rep-1", author_email: "s002@example.edu", author_name: "陳小華",
      body: "第 3 項量表授權我週五前會整理好目前回覆狀態，Meeting 時直接向王老師報告。",
      created_at: "2026-11-26T13:20:00Z",
    }],
    converted_task_ids: [], created_at: "2026-11-21T10:00:00Z", phase_id: null, resolved_by: null, resolved_at: null,
  }));
  return { phases, events, discussions: buildDefaultPhaseDiscussions(phases, discussions) };
}

/**
 * Assemble the complete initial HubDataset from `seed/project-seed.json`.
 * @param rawSeed Parsed JSON object from `seed/project-seed.json`.
 * @returns Ready-to-use HubDataset for Demo Mode and schema migrations.
 */
export function buildInitialDemoDataset(rawSeed: Record<string, unknown>): HubDataset {
  const projectSettings = parseProjectSettings((rawSeed.project_settings ?? {}) as Record<string, unknown>);
  const allowedEmails = buildAllowedEmails((rawSeed.allowed_emails as Record<string, unknown>[]) ?? []);
  const memberProfiles: MemberProfile[] = allowedEmails.map((entry) => ({
    email: entry.email, display_name: entry.display_name, nickname: entry.nickname, role: entry.default_role,
    responsibility: entry.responsibility, permissions: resolveRolePermissions(entry.default_role, DEFAULT_ROLE_TEMPLATES),
    is_active: entry.is_active,
  }));
  const arrays = parseSeedArrays(rawSeed);
  const emailAuto = buildDefaultEmailAutomation();
  const reportAuto = buildDefaultReportAutomation();
  const baseDataset: HubDataset = {
    schema_version: 1, project_settings: projectSettings, allowed_emails: allowedEmails,
    member_profiles: memberProfiles, role_templates: [...DEFAULT_ROLE_TEMPLATES],
    phases: arrays.phases, tasks: [...DEMO_TASKS_FIXTURE], task_comments: [...DEMO_COMMENTS_FIXTURE],
    discussions: arrays.discussions, schedule_events: arrays.events, meeting_notes: [...DEMO_MEETINGS_FIXTURE],
    announcements: [...DEMO_ANNOUNCEMENTS_FIXTURE], resources: [...DEMO_RESOURCES_FIXTURE],
    resource_annotations: [],
    audit_logs: buildDemoAuditLogs(memberProfiles),
    email_automation_settings: emailAuto, report_automation_settings: reportAuto,
    email_outbox: [{
      id: "outbox-seed-1", created_at: "2026-11-26T10:01:00Z", trigger_type: "pinned_announcement",
      recipients: allowedEmails.filter((m) => m.default_role !== "advisor").map((m) => m.email),
      subject: "[腦中的小怪獸製造所] [置頂公告] 11/30 專題計劃書與報名表繳交提醒",
      body: "請各位組員在 11/29 20:00 前確認各自負責段落與簽名欄位，週一統一送交諮臨系辦。",
      status: "sent_demo",
    }],
    weekly_reports: [],
    user_preferences: { "s001@example.edu": DEFAULT_USER_PREFS },
  };
  const sampleWeeklyMd = buildProgressReportMarkdown(baseDataset, "weekly", "2026-11-27");
  logger.info(`seed dataset initialized tasks=${DEMO_TASKS_FIXTURE.length} phases=${arrays.phases.length}`);
  return {
    ...baseDataset,
    weekly_reports: [{
      id: "rep-seed-1", report_type: "weekly", period_label: "2026-11-27 週報",
      created_at: "2026-11-27T09:00:00Z", markdown: sampleWeeklyMd,
    }],
  };
}
