/**
 * @file Topbar navigation header and personalized warm greeting + daily micro-humor quote banner.
 */
import { formatGreeting, pickDailyQuote } from "../../domain/greetings.ts";
import type { PresenceMember } from "../../domain/presence.ts";
import type { MemberProfile, ProjectSettings } from "../../domain/types.ts";
import { Icon } from "./Icons.tsx";
import { PresenceBar } from "./PresenceBar.tsx";

/**
 * Render workspace topbar and personalized nickname greeting + daily quote card.
 * @param props Project settings, active user, mode, actor count, and action callbacks.
 * @returns Topbar and greeting banner JSX.
 */
export function TopbarGreeting(props: {
  readonly settings: ProjectSettings;
  readonly user: MemberProfile;
  readonly mode: "demo" | "live";
  readonly activeMemberCount: number;
  readonly unreadNotificationCount: number;
  readonly onlinePeers: readonly PresenceMember[];
  readonly onGoOverview: () => void;
  readonly onOpenSearch: () => void;
  readonly onOpenNotifications: () => void;
  readonly onExportWeekly: () => void;
  readonly onNewTask: () => void;
  readonly onSwitchActor: (email: string) => void;
  readonly onLogout: () => void;
  readonly members: readonly MemberProfile[];
}) {
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const greetingText = formatGreeting(props.settings.greeting_templates, props.user.nickname, now.getHours());
  const quote = pickDailyQuote(props.settings.daily_quotes, todayKey);

  return (
    <>
      <header className="topbar">
        <div className="brand" role="button" tabIndex={0} onClick={props.onGoOverview}>
          <span className="brand-title">{props.settings.title}</span>
          <span className="brand-sub">
            {props.settings.department} · 指導老師：{props.settings.advisor_name}
          </span>
        </div>

        <div className="status">
          <span>
            <i className="dot" />
            {props.mode === "live" ? "Supabase Live 模式" : "Demo 完整體驗模式"}
          </span>
          <PresenceBar peers={props.onlinePeers} selfEmail={props.user.email} />
          <span className="num">{props.activeMemberCount} 位白名單成員</span>
          {props.mode === "demo" ? (
            <select
              className="select"
              style={{ width: "auto", padding: "4px 10px", fontSize: "12.5px" }}
              aria-label="切換 Demo 身分"
              value={props.user.email}
              onChange={(e) => props.onSwitchActor(e.target.value)}
            >
              {props.members.filter((m) => m.is_active).map((m) => (
                <option key={m.email} value={m.email}>
                  {m.display_name} ({m.role})
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="actions">
          <button type="button" className="btn btn-ghost btn-sm" aria-label="全域快速搜尋" onClick={props.onOpenSearch}>
            <Icon name="search" />
            搜尋 ⌘K
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="開啟個人通知"
            onClick={props.onOpenNotifications}
          >
            <Icon name="bell" />
            通知
            {props.unreadNotificationCount > 0 ? (
              <span className="pill-tag danger mono" style={{ padding: "1px 6px", fontSize: 11 }}>
                {props.unreadNotificationCount}
              </span>
            ) : null}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={props.onExportWeekly}>
            <Icon name="download" />
            匯出週報
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={props.onNewTask}>
            <Icon name="plus" />
            新增任務
          </button>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="登出" onClick={props.onLogout}>
            <Icon name="logout" />
          </button>
        </div>
      </header>

      <div className="greeting-bar">
        <div>
          <div className="greeting-main">{greetingText}</div>
          {quote.text ? (
            <div className="quote-line">
              {quote.isSpecial ? <span className="pill-tag good" style={{ marginRight: 8 }}>今日特別里程碑彩蛋</span> : null}
              {quote.text}
            </div>
          ) : null}
        </div>
        <span className="pill-tag mono">
          {props.user.display_name} · {props.user.role}
        </span>
      </div>
    </>
  );
}
