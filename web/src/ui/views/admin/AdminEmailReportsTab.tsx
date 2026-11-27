/**
 * @file Admin Tab 3: Email Automation, Daily/Weekly Report Builder & Email Outbox Preview.
 */
import { useState } from "react";
import { REPORT_SECTION_META } from "../../../domain/reports.ts";
import type {
  EmailAutomationSettings,
  EmailOutboxItem,
  ReportAutomationSettings,
  ReportSectionKey,
  WeeklyReportArchive,
} from "../../../domain/types.ts";
import { ResizableSplit } from "../../components/ResizableSplit.tsx";

/**
 * Render Daily Digest & Weekly Report section checkboxes and schedule controls.
 * @param props Current report settings and update callback.
 * @returns Report automation card JSX.
 */
function ReportAutomationCard(props: {
  readonly settings: ReportAutomationSettings;
  readonly onSave: (patch: Partial<ReportAutomationSettings>) => Promise<void>;
  readonly onGenerateReport: (type: "daily" | "weekly") => Promise<void>;
}) {
  const [daily, setDaily] = useState(props.settings.daily_digest);
  const [weekly, setWeekly] = useState(props.settings.weekly_report);

  /**
   * Toggle a report content section key in either Daily or Weekly config.
   * @param target Target schedule (`daily` or `weekly`).
   * @param key Section key.
   */
  const toggleSection = (target: "daily" | "weekly", key: ReportSectionKey) => {
    const setter = target === "daily" ? setDaily : setWeekly;
    setter((cur) => ({
      ...cur,
      sections: cur.sections.includes(key) ? cur.sections.filter((s) => s !== key) : [...cur.sections, key],
    }));
  };

  return (
    <div className="card stack">
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="eyebrow">資料表：report_automation_settings</div>
          <div className="h2">日報 / 週報排程與內容區塊勾選</div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => props.onSave({ daily_digest: daily, weekly_report: weekly })}>
          儲存報表設定
        </button>
      </div>

      <div className="grid-2" style={{ gap: 12 }}>
        <div className="subcard stack" style={{ gap: 8 }}>
          <label className="row" style={{ justifyContent: "space-between" }}>
            <strong>每日總結（Daily Digest）</strong>
            <input type="checkbox" checked={daily.enabled} onChange={(e) => setDaily({ ...daily, enabled: e.target.checked })} />
          </label>
          <input className="input mono" type="time" value={daily.time_local} onChange={(e) => setDaily({ ...daily, time_local: e.target.value })} />
          {REPORT_SECTION_META.map((sec) => (
            <label key={sec.key} className="row small">
              <input type="checkbox" checked={daily.sections.includes(sec.key)} onChange={() => toggleSection("daily", sec.key)} />
              <span>{sec.label}</span>
            </label>
          ))}
          <button type="button" className="btn btn-soft btn-sm" onClick={() => props.onGenerateReport("daily")}>立即預覽並歸檔日報</button>
        </div>

        <div className="subcard stack" style={{ gap: 8 }}>
          <label className="row" style={{ justifyContent: "space-between" }}>
            <strong>每週總結（Weekly Report）</strong>
            <input type="checkbox" checked={weekly.enabled} onChange={(e) => setWeekly({ ...weekly, enabled: e.target.checked })} />
          </label>
          <select className="select" aria-label="週報收件群組" value={weekly.recipient_mode} onChange={(e) => setWeekly({ ...weekly, recipient_mode: e.target.value as typeof weekly.recipient_mode })}>
            <option value="all_members">組員全員</option>
            <option value="members_and_advisor">組員全員 ＋ 指導老師</option>
            <option value="admin_review_first">隊長審核後寄出</option>
          </select>
          {REPORT_SECTION_META.map((sec) => (
            <label key={sec.key} className="row small">
              <input type="checkbox" checked={weekly.sections.includes(sec.key)} onChange={() => toggleSection("weekly", sec.key)} />
              <span>{sec.label} {sec.requiredNote ? `(${sec.requiredNote})` : ""}</span>
            </label>
          ))}
          <button type="button" className="btn btn-soft btn-sm" onClick={() => props.onGenerateReport("weekly")}>立即預覽並歸檔週報</button>
        </div>
      </div>
    </div>
  );
}

/**
 * Render Email Automation rules, Report Builder, and Outbox/Archive inspector.
 * @param props Email settings, report settings, outbox items, archives, and save/scan handlers.
 * @returns Email & Reports Admin tab JSX.
 */
export function AdminEmailReportsTab(props: {
  readonly emailSettings: EmailAutomationSettings;
  readonly reportSettings: ReportAutomationSettings;
  readonly outbox: readonly EmailOutboxItem[];
  readonly archives: readonly WeeklyReportArchive[];
  readonly onSaveEmail: (patch: Partial<EmailAutomationSettings>) => Promise<void>;
  readonly onSaveReport: (patch: Partial<ReportAutomationSettings>) => Promise<void>;
  readonly onRunDueScan: () => Promise<void>;
  readonly onGenerateReport: (type: "daily" | "weekly") => Promise<void>;
}) {
  const [draft, setDraft] = useState(props.emailSettings);
  const [daysText, setDaysText] = useState(props.emailSettings.due_reminder_days.join(", "));

  /**
   * Persist email automation settings including parsed reminder day array.
   */
  const saveEmail = () => {
    const days = daysText
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n));
    void props.onSaveEmail({ ...draft, due_reminder_days: days.length ? days : [3, 1, 0] });
  };

  return (
    <ResizableSplit
      restoreLabel="展開 Email Outbox 與歷史週報"
      main={
        <div className="stack">
          <div className="card stack">
            <div className="card-head" style={{ marginBottom: 0 }}>
              <div>
                <div className="eyebrow">資料表：email_automation_settings</div>
                <div className="h2">自動發送 Email 規則與排程</div>
              </div>
              <div className="row">
                <button type="button" className="btn btn-soft btn-sm" onClick={props.onRunDueScan}>立即執行到期掃描</button>
                <button type="button" className="btn btn-primary btn-sm" onClick={saveEmail}>儲存規則</button>
              </div>
            </div>

            <label className="subcard row" style={{ justifyContent: "space-between" }}>
              <span><strong>全域自動寄信開關</strong></span>
              <input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} />
            </label>
            <label className="row small" style={{ justifyContent: "space-between" }}>
              <span>任務被指派時寄信通知負責人</span>
              <input type="checkbox" checked={draft.notify_on_task_assign} onChange={(e) => setDraft({ ...draft, notify_on_task_assign: e.target.checked })} />
            </label>
            <label className="row small" style={{ justifyContent: "space-between" }}>
              <span>置頂重要公告時通知全部白名單成員</span>
              <input type="checkbox" checked={draft.notify_on_pinned_announcement} onChange={(e) => setDraft({ ...draft, notify_on_pinned_announcement: e.target.checked })} />
            </label>
            <label className="row small" style={{ justifyContent: "space-between" }}>
              <span>指導老師 Meeting 會前 24 小時提醒</span>
              <input type="checkbox" checked={draft.notify_before_advisor_meeting} onChange={(e) => setDraft({ ...draft, notify_before_advisor_meeting: e.target.checked })} />
            </label>
            <label className="row small" style={{ justifyContent: "space-between" }}>
              <span>任務到期 / 逾期自動提醒</span>
              <input type="checkbox" checked={draft.notify_on_due_reminder} onChange={(e) => setDraft({ ...draft, notify_on_due_reminder: e.target.checked })} />
            </label>
            <div className="grid-2" style={{ gap: 10 }}>
              <label className="small">到期提醒天數 (INT[])<input className="input mono" value={daysText} onChange={(e) => setDaysText(e.target.value)} /></label>
              <label className="small">每日掃描時間 ({draft.timezone})<input className="input mono" type="time" value={draft.scan_time_local} onChange={(e) => setDraft({ ...draft, scan_time_local: e.target.value })} /></label>
            </div>
            <label className="small">信件主旨前綴<input className="input" value={draft.subject_prefix} onChange={(e) => setDraft({ ...draft, subject_prefix: e.target.value })} /></label>
            <label className="small">通知信件範本<textarea className="textarea mono" value={draft.template_body} onChange={(e) => setDraft({ ...draft, template_body: e.target.value })} /></label>
          </div>

          <ReportAutomationCard settings={props.reportSettings} onSave={props.onSaveReport} onGenerateReport={props.onGenerateReport} />
        </div>
      }
      side={
        <div className="card stack">
          <div className="eyebrow">資料表：email_outbox & weekly_reports</div>
          <div className="h2">寄送紀錄與歷史報表預覽</div>
          {props.outbox.slice(0, 6).map((mail) => (
            <div key={mail.id} className="subcard stack" style={{ gap: 4, fontSize: 12.5 }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <strong>{mail.subject}</strong>
                <span className="pill-tag good">{mail.status}</span>
              </div>
              <div className="mono muted">To: {mail.recipients.join(", ")}</div>
              <div className="muted" style={{ whiteSpace: "pre-wrap", maxHeight: 80, overflow: "hidden" }}>{mail.body}</div>
            </div>
          ))}
          {props.archives[0] ? (
            <div className="subcard stack" style={{ gap: 6 }}>
              <div className="eyebrow">最新歸檔報表：{props.archives[0].period_label}</div>
              <pre className="mono small" style={{ whiteSpace: "pre-wrap", maxHeight: 200, overflowY: "auto" }}>
                {props.archives[0].markdown}
              </pre>
            </div>
          ) : null}
        </div>
      }
    />
  );
}
