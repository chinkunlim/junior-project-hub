/**
 * @file Non-destructive schema migration for Demo Mode localStorage and JSON backup imports.
 */
import { buildDefaultPhaseDiscussions } from "./phaseDiscussions.ts";
import type { HubDataset, Phase } from "./types.ts";

export const CURRENT_SCHEMA_VERSION = 1;

/**
 * Normalize phase records from older backups by backfilling early-start fields non-destructively.
 * @param rawPhases Phase array stored in older localStorage/JSON payload.
 * @param fallback Baseline phase array from seed.
 * @returns Normalized Phase array with required started_early metadata.
 */
function normalizePhases(rawPhases: readonly Phase[] | undefined, fallback: readonly Phase[]): Phase[] {
  const source = rawPhases?.length ? rawPhases : fallback;
  return source.map((p) => ({
    ...p,
    started_early: Boolean(p.started_early),
    started_by: p.started_by ?? null,
    started_at: p.started_at ?? null,
  }));
}

/**
 * Merge partial project_settings while preserving existing user customizations.
 * @param rawSettings Partial project_settings from older payload.
 * @param defaultSettings Baseline project_settings.
 * @returns Merged ProjectSettings.
 */
function mergeProjectSettings(
  rawSettings: Partial<HubDataset["project_settings"]> | undefined,
  defaultSettings: HubDataset["project_settings"],
): HubDataset["project_settings"] {
  return {
    ...defaultSettings,
    ...(rawSettings ?? {}),
    greeting_templates: {
      ...defaultSettings.greeting_templates,
      ...(rawSettings?.greeting_templates ?? {}),
    },
    daily_quotes: {
      ...defaultSettings.daily_quotes,
      ...(rawSettings?.daily_quotes ?? {}),
    },
  };
}

/**
 * Merge partial report automation settings without wiping user-selected sections.
 * @param rawReports Partial report_automation_settings.
 * @param defaultReports Baseline report_automation_settings.
 * @returns Merged ReportAutomationSettings.
 */
function mergeReportSettings(
  rawReports: Partial<HubDataset["report_automation_settings"]> | undefined,
  defaultReports: HubDataset["report_automation_settings"],
): HubDataset["report_automation_settings"] {
  return {
    daily_digest: { ...defaultReports.daily_digest, ...(rawReports?.daily_digest ?? {}) },
    weekly_report: { ...defaultReports.weekly_report, ...(rawReports?.weekly_report ?? {}) },
  };
}

/**
 * Merge partial or older-schema dataset payloads with defaults without overwriting user data.
 * @param raw Unknown parsed JSON payload from localStorage or backup file.
 * @param defaults Fresh baseline dataset built from seed/project-seed.json.
 * @returns Migrated HubDataset guaranteed to satisfy current schema_version.
 */
export function migrateHubDataset(raw: unknown, defaults: HubDataset): HubDataset {
  if (!raw || typeof raw !== "object") return defaults;
  const src = raw as Partial<HubDataset>;
  const phases = normalizePhases(src.phases, defaults.phases);
  const baseDiscussions = Array.isArray(src.discussions) ? src.discussions : defaults.discussions;
  return {
    schema_version: CURRENT_SCHEMA_VERSION,
    project_settings: mergeProjectSettings(src.project_settings, defaults.project_settings),
    allowed_emails: src.allowed_emails?.length ? src.allowed_emails : defaults.allowed_emails,
    member_profiles: src.member_profiles?.length ? src.member_profiles : defaults.member_profiles,
    role_templates: src.role_templates?.length ? src.role_templates : defaults.role_templates,
    phases,
    tasks: Array.isArray(src.tasks) ? src.tasks : defaults.tasks,
    task_comments: Array.isArray(src.task_comments) ? src.task_comments : defaults.task_comments,
    discussions: buildDefaultPhaseDiscussions(phases, baseDiscussions),
    schedule_events: Array.isArray(src.schedule_events) ? src.schedule_events : defaults.schedule_events,
    meeting_notes: Array.isArray(src.meeting_notes) ? src.meeting_notes : defaults.meeting_notes,
    announcements: Array.isArray(src.announcements) ? src.announcements : defaults.announcements,
    resources: Array.isArray(src.resources) ? src.resources : defaults.resources,
    resource_annotations: Array.isArray(src.resource_annotations) ? src.resource_annotations : defaults.resource_annotations,
    audit_logs: Array.isArray(src.audit_logs) ? src.audit_logs : defaults.audit_logs,
    email_automation_settings: { ...defaults.email_automation_settings, ...(src.email_automation_settings ?? {}) },
    report_automation_settings: mergeReportSettings(src.report_automation_settings, defaults.report_automation_settings),
    email_outbox: Array.isArray(src.email_outbox) ? src.email_outbox : defaults.email_outbox,
    weekly_reports: Array.isArray(src.weekly_reports) ? src.weekly_reports : defaults.weekly_reports,
    user_preferences: { ...defaults.user_preferences, ...(src.user_preferences ?? {}) },
  };
}

/**
 * Validate whether an imported JSON string is a valid HubDataset backup object.
 * @param jsonText Raw JSON string uploaded by an admin user.
 * @returns Parsed raw object if structurally valid, otherwise throws an Error.
 */
export function validateImportPayload(jsonText: string): Record<string, unknown> {
  const parsed = JSON.parse(jsonText) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("匯入失敗：JSON 根節點必須為物件。");
  }
  return parsed as Record<string, unknown>;
}
