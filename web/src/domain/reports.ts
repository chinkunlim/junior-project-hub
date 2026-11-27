/**
 * @file Automated daily/weekly report builder and task due reminder scanner.
 */
import { isActiveRecord } from "./archive.ts";
import { pickDailyQuote } from "./greetings.ts";
import { computePhaseBar } from "./calendar.ts";
import { summarizePhaseDiscussions } from "./phaseDiscussions.ts";
import type { EmailOutboxItem, HubDataset, MemberProfile, ReportSectionKey } from "./types.ts";

export interface ReportSectionMeta {
  readonly key: ReportSectionKey;
  readonly label: string;
  readonly requiredNote?: string;
}

export const REPORT_SECTION_META: readonly ReportSectionMeta[] = Object.freeze([
  { key: "weekly_todos", label: "這一週待辦事項（含負責人與截止日）", requiredNote: "核心必備" },
  { key: "phase_progress", label: "各階段細項完成進度（含完成者標註）" },
  { key: "weekly_completed", label: "本週已完成成果與連結" },
  { key: "blocked_and_overdue", label: "卡關項目與逾期警示" },
  { key: "member_contributions", label: "組員任務與操作貢獻統計" },
  { key: "next_advisor_meeting", label: "下次指導老師 Meeting 議程與準備度" },
  { key: "daily_quote", label: "附帶今日微幽默動機一句話" },
]);

/**
 * Map a member email to display nickname + name for readable reports.
 * @param email Member email address.
 * @param members Member profile list.
 * @returns Human-readable member label.
 */
function formatMemberName(email: string, members: readonly MemberProfile[]): string {
  const found = members.find((m) => m.email === email);
  return found ? `${found.display_name} (${found.nickname})` : email;
}

/**
 * Render the weekly to-do list section of a progress report.
 * @param dataset Complete hub dataset.
 * @returns Markdown lines for active pending/in-progress/review tasks.
 */
function renderWeeklyTodosSection(dataset: HubDataset): string {
  const activeTasks = dataset.tasks.filter((t) => isActiveRecord(t) && t.status !== "done");
  const lines = ["## 本週待辦事項（To-Do）"];
  if (!activeTasks.length) {
    lines.push("- 目前所有任務皆已完成。");
    return lines.join("\n");
  }
  for (const task of activeTasks) {
    const owners = task.assignees.map((e) => formatMemberName(e, dataset.member_profiles)).join("、") || "未指派";
    lines.push(`- [${task.status}] **${task.title}**｜負責人：${owners}｜截止：${task.due_date || "未定"}`);
  }
  return lines.join("\n");
}

/**
 * Render phase progress and blocked checklist summary.
 * @param dataset Complete hub dataset.
 * @returns Markdown lines for all 6 project phases.
 */
function renderPhaseProgressSection(dataset: HubDataset): string {
  const lines = ["## 各階段細項進度"];
  for (const phase of dataset.phases) {
    const bar = computePhaseBar(
      phase,
      dataset.project_settings.project_start_date,
      dataset.project_settings.project_end_date,
    );
    const blockNote = phase.blocked ? ` [卡關: ${phase.blocked_reason || "待排除"}]` : "";
    const earlyNote = phase.started_early && bar.completionPct < 100 ? " [提前執行中]" : "";
    const discSummary = summarizePhaseDiscussions(phase.id, dataset.discussions);
    const discNote = discSummary.threads.length ? ` [${discSummary.label}]` : "";
    lines.push(`- **${phase.title}**：${bar.doneCount}/${bar.totalCount} (${bar.completionPct}%)${earlyNote}${blockNote}${discNote}`);
  }
  return lines.join("\n");
}

/**
 * Render blocked and overdue tasks section.
 * @param dataset Complete hub dataset.
 * @param todayDate Reference date YYYY-MM-DD.
 * @returns Markdown warning section.
 */
function renderBlockedOverdueSection(dataset: HubDataset, todayDate: string): string {
  const flagged = dataset.tasks.filter(
    (t) => isActiveRecord(t) && t.status !== "done" && (t.blocked || (t.due_date && t.due_date < todayDate)),
  );
  const lines = ["## 卡關與逾期警示"];
  if (!flagged.length) {
    lines.push("- 目前無卡關或逾期任務。");
    return lines.join("\n");
  }
  for (const t of flagged) {
    const reason = t.blocked ? `卡關：${t.blocked_reason}` : `已逾期 (${t.due_date})`;
    lines.push(`- **${t.title}** — ${reason}`);
  }
  return lines.join("\n");
}

/**
 * Render completed deliverables, member contribution stats, and next advisor meeting.
 * @param section Section identifier.
 * @param dataset Complete hub dataset.
 * @param todayDate Reference date YYYY-MM-DD.
 * @returns Markdown block for the requested section.
 */
function renderAuxiliarySection(
  section: ReportSectionKey,
  dataset: HubDataset,
  todayDate: string,
): string {
  if (section === "weekly_completed") {
    const done = dataset.tasks.filter((t) => isActiveRecord(t) && t.status === "done");
    return ["## 已完成項目", ...(done.length ? done.map((t) => `- ${t.title}`) : ["- 本期尚無完成項目"])].join("\n");
  }
  if (section === "member_contributions") {
    const rows = dataset.member_profiles.map((m) => {
      const doneCount = dataset.tasks.filter((t) => isActiveRecord(t) && t.status === "done" && t.assignees.includes(m.email)).length;
      const opsCount = dataset.audit_logs.filter((a) => a.actor_email === m.email).length;
      return `- ${m.display_name}：完成 ${doneCount} 項任務 · 系統紀錄 ${opsCount} 次操作`;
    });
    return ["## 組員貢獻統計", ...rows].join("\n");
  }
  if (section === "next_advisor_meeting") {
    const nextEvt = dataset.schedule_events.find(
      (e) => e.event_type === "advisor_meeting" && e.status === "upcoming",
    );
    if (!nextEvt) return "## 下次指導老師 Meeting\n- 目前尚無排定會議。";
    const done = nextEvt.checklist.filter((c) => c.done).length;
    return [
      "## 下次指導老師 Meeting",
      `- 主題：**${nextEvt.title}**（${nextEvt.start_at.slice(0, 16).replace("T", " ")}）`,
      `- 議程：${nextEvt.agenda}`,
      `- 會前準備完成度：${done}/${nextEvt.checklist.length}`,
    ].join("\n");
  }
  if (section === "daily_quote") {
    const quote = pickDailyQuote(dataset.project_settings.daily_quotes, todayDate);
    return quote.text ? `> 今日動機句：${quote.text}` : "";
  }
  return "";
}

/**
 * Build a Markdown progress report using the admin-configured section checkboxes.
 * @param dataset Complete hub dataset.
 * @param reportType Report mode: daily or weekly.
 * @param todayDate Reference date (YYYY-MM-DD).
 * @returns Rendered Markdown report string.
 */
export function buildProgressReportMarkdown(
  dataset: HubDataset,
  reportType: "daily" | "weekly",
  todayDate: string,
): string {
  const cfg = reportType === "daily"
    ? dataset.report_automation_settings.daily_digest
    : dataset.report_automation_settings.weekly_report;
  const header = `# 《${dataset.project_settings.title}》${reportType === "daily" ? "每日總結" : "每週進度報告"}（${todayDate}）`;
  const parts: string[] = [header, `指導老師：${dataset.project_settings.advisor_name}`];
  for (const key of cfg.sections) {
    if (key === "weekly_todos") parts.push(renderWeeklyTodosSection(dataset));
    else if (key === "phase_progress") parts.push(renderPhaseProgressSection(dataset));
    else if (key === "blocked_and_overdue") parts.push(renderBlockedOverdueSection(dataset, todayDate));
    else {
      const aux = renderAuxiliarySection(key, dataset, todayDate);
      if (aux) parts.push(aux);
    }
  }
  return parts.join("\n\n");
}

/**
 * Substitute template placeholders for notification emails.
 * @param template Template string with `{{member_name}}`, `{{task_title}}`, `{{due_date}}`.
 * @param vars Key-value placeholder map.
 * @returns Rendered message body.
 */
export function renderEmailTemplate(template: string, vars: Record<string, string>): string {
  let output = template;
  for (const [k, v] of Object.entries(vars)) {
    output = output.replaceAll(`{{${k}}}`, v);
  }
  return output;
}

/**
 * Scan active tasks against configured reminder day offsets (e.g. [3, 1, 0]) and produce outbox drafts.
 * @param dataset Complete hub dataset.
 * @param todayDate Reference date (YYYY-MM-DD).
 * @returns Array of EmailOutboxItem entries to enqueue.
 */
export function scanDueReminders(dataset: HubDataset, todayDate: string): EmailOutboxItem[] {
  const emailCfg = dataset.email_automation_settings;
  if (!emailCfg.enabled || !emailCfg.notify_on_due_reminder) return [];
  const todayMs = Date.parse(`${todayDate.slice(0, 10)}T00:00:00Z`);
  const out: EmailOutboxItem[] = [];
  for (const task of dataset.tasks) {
    if (!isActiveRecord(task) || task.status === "done" || !task.due_date || !task.assignees.length) continue;
    const dueMs = Date.parse(`${task.due_date.slice(0, 10)}T00:00:00Z`);
    const daysLeft = Math.round((dueMs - todayMs) / 86_400_000);
    if (!emailCfg.due_reminder_days.includes(daysLeft) && daysLeft >= 0) continue;
    const label = daysLeft < 0 ? `已逾期 ${Math.abs(daysLeft)} 天` : daysLeft === 0 ? "今日截止" : `剩 ${daysLeft} 天`;
    const subject = `${emailCfg.subject_prefix} [到期提醒:${label}] ${task.title}`;
    const body = renderEmailTemplate(emailCfg.template_body, {
      member_name: task.assignees.map((e) => formatMemberName(e, dataset.member_profiles)).join("、"),
      task_title: task.title,
      due_date: task.due_date,
    });
    out.push({
      id: `outbox-${task.id}-${todayDate}`,
      created_at: new Date().toISOString(),
      trigger_type: "due_reminder",
      recipients: [...task.assignees],
      subject,
      body,
      status: "queued_demo",
    });
  }
  return out;
}
