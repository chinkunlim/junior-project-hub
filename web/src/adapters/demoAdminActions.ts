/**
 * @file Pure dataset mutation functions for DemoRepository admin settings, reports, and team permissions.
 */
import { resolveRolePermissions } from "../domain/permissions.ts";
import { buildProgressReportMarkdown, scanDueReminders } from "../domain/reports.ts";
import type {
  AllowedEmail,
  DailyQuotesConfig,
  EmailAutomationSettings,
  GreetingTemplates,
  HubDataset,
  MemberProfile,
  PermissionMap,
  ProjectSettings,
  ReportAutomationSettings,
  RoleTemplate,
  RoleType,
  WeeklyReportArchive,
} from "../domain/types.ts";
import { appendAudit, enqueueOutbox, nextId } from "./demoMutations.ts";

/**
 * Add a whitelisted email & member profile to the dataset with audit log.
 * @param dataset Current dataset.
 * @param actor Admin actor.
 * @param entry Whitelist fields.
 * @returns Updated HubDataset.
 */
export function applyAddWhitelist(
  dataset: HubDataset,
  actor: MemberProfile,
  entry: Omit<AllowedEmail, "student_id"> & { student_id?: string },
): HubDataset {
  const email = entry.email.trim().toLowerCase();
  if (dataset.allowed_emails.some((a) => a.email.toLowerCase() === email)) {
    throw new Error(`${email} 已存在白名單中。`);
  }
  const wl: AllowedEmail = {
    email, student_id: entry.student_id ?? "", display_name: entry.display_name.trim(),
    nickname: entry.nickname.trim() || entry.display_name.trim(),
    default_role: entry.default_role, responsibility: entry.responsibility, is_active: entry.is_active,
  };
  const profile: MemberProfile = {
    email: wl.email, display_name: wl.display_name, nickname: wl.nickname, role: wl.default_role,
    responsibility: wl.responsibility, is_active: wl.is_active,
    permissions: resolveRolePermissions(wl.default_role, dataset.role_templates),
  };
  return appendAudit({
    ...dataset,
    allowed_emails: [...dataset.allowed_emails, wl],
    member_profiles: [...dataset.member_profiles, profile],
  }, actor, {
    module: "team", action: "create", target_id: wl.email, target_title: wl.display_name,
    before_data: null, after_data: { role: wl.default_role, is_active: wl.is_active },
    summary: `新增白名單帳號 ${wl.email} (${wl.default_role})`,
  });
}

/**
 * Update whitelist entry and sync corresponding member profile fields.
 * @param dataset Current dataset.
 * @param actor Admin actor.
 * @param email Target email.
 * @param patch Partial whitelist fields.
 * @returns Updated HubDataset.
 */
export function applyUpdateWhitelist(
  dataset: HubDataset,
  actor: MemberProfile,
  email: string,
  patch: Partial<AllowedEmail>,
): HubDataset {
  const target = dataset.allowed_emails.find((a) => a.email.toLowerCase() === email.toLowerCase());
  if (!target) return dataset;
  const updated: AllowedEmail = { ...target, ...patch };
  const allowed_emails = dataset.allowed_emails.map((a) =>
    a.email.toLowerCase() === email.toLowerCase() ? updated : a,
  );
  const member_profiles = dataset.member_profiles.map((m) => {
    if (m.email.toLowerCase() !== email.toLowerCase()) return m;
    const roleChanged = updated.default_role !== m.role;
    return {
      ...m,
      is_active: updated.is_active,
      role: updated.default_role,
      display_name: updated.display_name,
      nickname: updated.nickname,
      responsibility: updated.responsibility,
      permissions: roleChanged ? resolveRolePermissions(updated.default_role, dataset.role_templates) : m.permissions,
    };
  });
  return appendAudit({ ...dataset, allowed_emails, member_profiles }, actor, {
    module: "team", action: "update", target_id: updated.email, target_title: updated.display_name,
    before_data: { is_active: target.is_active, role: target.default_role },
    after_data: { is_active: updated.is_active, role: updated.default_role },
    summary: `更新白名單 ${updated.email}`,
  });
}

/**
 * Update a role template's default permissions in dataset.
 * @param dataset Current dataset.
 * @param actor Admin actor.
 * @param role Target role.
 * @param permissions New permission map.
 * @returns Tuple of next dataset and updated RoleTemplate.
 */
export function applyUpdateRoleTemplate(
  dataset: HubDataset,
  actor: MemberProfile,
  role: RoleType,
  permissions: PermissionMap,
): { readonly next: HubDataset; readonly updated: RoleTemplate } {
  const existing = dataset.role_templates.find((t) => t.role === role);
  const updated: RoleTemplate = { role, label: existing?.label ?? role, permissions: { ...permissions } };
  const role_templates = dataset.role_templates.map((t) => (t.role === role ? updated : t));
  const next = appendAudit({ ...dataset, role_templates }, actor, {
    module: "team", action: "permission_change", target_id: role, target_title: `角色模板 ${role}`,
    before_data: existing ? { ...existing.permissions } : null, after_data: { ...permissions },
    summary: `更新角色預設權限模板 (${role})`,
  });
  return { next, updated };
}

/**
 * Apply dynamic 14-permission updates to an individual member profile.
 * @param dataset Current dataset.
 * @param actor Admin actor.
 * @param email Member email.
 * @param patch Partial permission map.
 * @returns Updated HubDataset.
 */
export function applyUpdateMemberPerms(
  dataset: HubDataset,
  actor: MemberProfile,
  email: string,
  patch: Partial<PermissionMap>,
): HubDataset {
  const target = dataset.member_profiles.find((m) => m.email.toLowerCase() === email.toLowerCase());
  if (!target) throw new Error("找不到組員設定檔。");
  const nextPerms: PermissionMap = { ...target.permissions, ...patch };
  const member_profiles = dataset.member_profiles.map((m) =>
    m.email.toLowerCase() === email.toLowerCase() ? { ...m, permissions: nextPerms } : m,
  );
  return appendAudit({ ...dataset, member_profiles }, actor, {
    module: "team", action: "permission_change", target_id: target.email, target_title: target.display_name,
    before_data: { ...target.permissions }, after_data: { ...nextPerms },
    summary: `調整 ${target.display_name} 的動態權限矩陣`,
  });
}

/**
 * Apply project settings or greetings/quotes updates with audit log.
 * @param dataset Current dataset.
 * @param actor Admin actor.
 * @param patch Partial project settings.
 * @returns Updated HubDataset.
 */
export function applyProjectSettingsPatch(
  dataset: HubDataset,
  actor: MemberProfile,
  patch: Partial<ProjectSettings>,
): HubDataset {
  const before = dataset.project_settings;
  const after = { ...before, ...patch };
  return appendAudit({ ...dataset, project_settings: after }, actor, {
    module: "settings", action: "update", target_id: "project_settings", target_title: "專案與整合設定",
    before_data: { title: before.title, project_start_date: before.project_start_date },
    after_data: { title: after.title, project_start_date: after.project_start_date },
    summary: "更新專案基本資訊、問候語或整合連結",
  });
}

/**
 * Apply email or report automation updates with audit log.
 * @param dataset Current dataset.
 * @param actor Admin actor.
 * @param emailPatch Optional email automation patch.
 * @param reportPatch Optional report automation patch.
 * @returns Updated HubDataset.
 */
export function applyAutomationPatch(
  dataset: HubDataset,
  actor: MemberProfile,
  emailPatch: Partial<EmailAutomationSettings> | null,
  reportPatch: Partial<ReportAutomationSettings> | null,
): HubDataset {
  let next = dataset;
  if (emailPatch) {
    next = appendAudit({ ...next, email_automation_settings: { ...next.email_automation_settings, ...emailPatch } }, actor, {
      module: "settings", action: "update", target_id: "email_automation_settings", target_title: "自動 Email 規則",
      before_data: null, after_data: { enabled: emailPatch.enabled ?? next.email_automation_settings.enabled },
      summary: "更新自動 Email 與到期提醒排程設定",
    });
  }
  if (reportPatch) {
    const afterReport: ReportAutomationSettings = {
      daily_digest: { ...next.report_automation_settings.daily_digest, ...(reportPatch.daily_digest ?? {}) },
      weekly_report: { ...next.report_automation_settings.weekly_report, ...(reportPatch.weekly_report ?? {}) },
    };
    next = appendAudit({ ...next, report_automation_settings: afterReport }, actor, {
      module: "reports", action: "update", target_id: "report_automation_settings", target_title: "日報/週報自動化",
      before_data: null, after_data: { weekly_sections: afterReport.weekly_report.sections },
      summary: "更新日報與週報排程及內容區塊勾選設定",
    });
  }
  return next;
}

/**
 * Scan due reminders and enqueue outbox messages in Demo dataset.
 * @param dataset Current dataset.
 * @param actor Active or system actor.
 * @param todayDate Reference date YYYY-MM-DD.
 * @returns Tuple of updated dataset and queued count.
 */
export function applyDueScan(
  dataset: HubDataset,
  actor: MemberProfile,
  todayDate: string,
): { readonly next: HubDataset; readonly count: number } {
  const items = scanDueReminders(dataset, todayDate);
  if (!items.length) return { next: dataset, count: 0 };
  let next = dataset;
  for (const item of items) {
    next = enqueueOutbox(next, {
      trigger_type: item.trigger_type, recipients: item.recipients,
      subject: item.subject, body: item.body, status: item.status,
    });
  }
  next = appendAudit(next, actor, {
    module: "reports", action: "email_sent", target_id: todayDate, target_title: "到期提醒掃描",
    before_data: null, after_data: { count: items.length },
    summary: `掃描到期任務並產生 ${items.length} 封提醒信紀錄`,
  });
  return { next, count: items.length };
}

/**
 * Generate and archive Daily/Weekly report and enqueue simulated email preview.
 * @param dataset Current dataset.
 * @param actor Active or system actor.
 * @param reportType Report mode.
 * @param todayDate Reference date YYYY-MM-DD.
 * @returns Tuple of updated dataset and archived report.
 */
export function applyArchiveReport(
  dataset: HubDataset,
  actor: MemberProfile,
  reportType: "daily" | "weekly",
  todayDate: string,
): { readonly next: HubDataset; readonly archive: WeeklyReportArchive } {
  const markdown = buildProgressReportMarkdown(dataset, reportType, todayDate);
  const archive: WeeklyReportArchive = {
    id: nextId("rep"), report_type: reportType,
    period_label: `${todayDate} ${reportType === "daily" ? "日報" : "週報"}`,
    created_at: new Date().toISOString(), markdown,
  };
  const cfg = reportType === "daily" ? dataset.report_automation_settings.daily_digest : dataset.report_automation_settings.weekly_report;
  const recipients = dataset.allowed_emails
    .filter((a) => a.is_active && (cfg.recipient_mode === "members_and_advisor" || a.default_role !== "advisor"))
    .map((a) => a.email);
  let next: HubDataset = { ...dataset, weekly_reports: [archive, ...dataset.weekly_reports] };
  next = enqueueOutbox(next, {
    trigger_type: `${reportType}_report`, recipients,
    subject: `${dataset.email_automation_settings.subject_prefix} ${archive.period_label}`,
    body: markdown, status: "sent_demo",
  });
  next = appendAudit(next, actor, {
    module: "reports", action: "email_sent", target_id: archive.id, target_title: archive.period_label,
    before_data: null, after_data: { recipient_count: recipients.length },
    summary: `產生並歸檔 ${archive.period_label}（收件人 ${recipients.length} 位）`,
  });
  return { next, archive };
}

export type { DailyQuotesConfig, GreetingTemplates };

/**
 * Validate whitelist login credentials and return updated dataset with login audit entry.
 * @param dataset Current dataset.
 * @param emailInput Raw email string.
 * @param method Auth method label.
 * @returns Tuple of next dataset and authenticated MemberProfile.
 */
export function applyWhitelistLogin(
  dataset: HubDataset,
  emailInput: string,
  method: "demo_switch" | "password" | "magic_link",
): { readonly next: HubDataset; readonly profile: MemberProfile } {
  const email = emailInput.trim().toLowerCase();
  const wl = dataset.allowed_emails.find((a) => a.email.toLowerCase() === email);
  if (!wl) throw new Error(`存取遭拒：${email} 不在團隊 Email 白名單內。`);
  if (!wl.is_active) throw new Error(`存取遭拒：${email} 已被管理員停用。`);
  const profile = dataset.member_profiles.find((m) => m.email.toLowerCase() === email);
  if (!profile) throw new Error("找不到對應的組員權限設定檔。");
  const next = appendAudit(dataset, profile, {
    module: "auth", action: "login", target_id: profile.email, target_title: profile.display_name,
    before_data: null, after_data: { auth_method: method }, summary: `${profile.display_name} 透過 ${method} 通過白名單驗證登入`,
  });
  return { next, profile };
}
