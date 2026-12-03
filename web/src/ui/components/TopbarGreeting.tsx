/**
 * @file Topbar navigation header and personalized warm greeting + daily micro-humor quote banner.
 */
import { useEffect, useRef, useState } from "react";
import { formatGreeting, pickDailyQuote } from "../../domain/greetings.ts";
import type { PresenceMember } from "../../domain/presence.ts";
import type { MemberProfile, ProjectSettings } from "../../domain/types.ts";
import type { HolidayMeta } from "../../domain/holidays.ts";
import { Icon } from "./Icons.tsx";
import { MonsterAvatarImg } from "./MonsterAvatarImg.tsx";
import { PresenceBar } from "./PresenceBar.tsx";

/**
 * Render collapsible user account & secondary workspace actions popover menu.
 * @param props Signed-in user, mode, member list, and secondary action callbacks.
 * @returns Compact user trigger + popover JSX.
 */
function TopbarUserMenu(props: {
  readonly user: MemberProfile;
  readonly mode: "demo" | "live";
  readonly activeMemberCount: number;
  readonly members: readonly MemberProfile[];
  readonly onExportWeekly: () => void;
  readonly onOpenBundle?: () => void;
  readonly onSwitchActor: (email: string) => void;
  readonly onOpenPasswordModal?: () => void;
  readonly onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    /** Close menu when clicking outside wrapper. @param e Pointer event. */
    const onOutside = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false); };
    /** Close menu on Escape key. @param e Keyboard event. */
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => { window.removeEventListener("mousedown", onOutside); window.removeEventListener("keydown", onEsc); };
  }, [open]);

  return (
    <div className="user-menu-wrap" ref={wrapRef}>
      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen((cur) => !cur)}>
        <span>{props.user.nickname}</span>
        <span className="small muted">{open ? "▲" : "▾"}</span>
      </button>
      {open ? (
        <div className="user-menu-pop stack" role="menu">
          <div className="small muted">
            <i className="dot" /> {props.mode === "live" ? "Supabase Live" : "Demo 體驗模式"} · {props.activeMemberCount} 位成員
          </div>
          {props.mode === "demo" ? (
            <select className="select" style={{ fontSize: 12.5 }} aria-label="切換 Demo 身分" value={props.user.email} onChange={(e) => { props.onSwitchActor(e.target.value); setOpen(false); }}>
              {props.members.filter((m) => m.is_active).map((m) => <option key={m.email} value={m.email}>{m.display_name} ({m.role})</option>)}
            </select>
          ) : null}
          {props.onOpenBundle ? <button type="button" className="btn btn-soft btn-sm" onClick={() => { setOpen(false); props.onOpenBundle?.(); }}>AI 批次發佈匯入</button> : null}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setOpen(false); props.onExportWeekly(); }}><Icon name="download" />匯出本週進度報告</button>
          {props.onOpenPasswordModal ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setOpen(false); props.onOpenPasswordModal?.(); }}>設定 / 修改密碼</button> : null}
          <button type="button" className="btn btn-danger btn-sm" onClick={() => { setOpen(false); props.onLogout(); }}><Icon name="logout" />登出帳號</button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Render workspace topbar and personalized nickname greeting + daily quote card.
 * @param props Project settings, active user, mode, actor count, and action callbacks.
 * @returns Topbar and greeting banner JSX.
 */
export function TopbarGreeting(props: {
  readonly settings: ProjectSettings;
  readonly user: MemberProfile;
  readonly avatarId?: string;
  readonly mode: "demo" | "live";
  readonly activeMemberCount: number;
  readonly unreadNotificationCount: number;
  readonly unreadChatCount?: number;
  readonly onlinePeers: readonly PresenceMember[];
  readonly onGoOverview: () => void;
  readonly onOpenSearch: () => void;
  readonly onOpenNotifications: () => void;
  readonly onOpenChat?: () => void;
  readonly onOpenBundle?: () => void;
  readonly onExportWeekly: () => void;
  readonly onNewTask: () => void;
  readonly onSwitchActor: (email: string) => void;
  readonly onOpenPasswordModal?: () => void;
  readonly onLogout: () => void;
  readonly members: readonly MemberProfile[];
  readonly holiday?: HolidayMeta | null;
}) {
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const baseGreeting = formatGreeting(props.settings.greeting_templates, props.user.nickname, now.getHours());
  const greetingText = props.holiday ? `${props.holiday.greetingPrefix} ${props.user.nickname}！` : baseGreeting;
  const quote = props.holiday
    ? { text: props.holiday.quote, isSpecial: true }
    : pickDailyQuote(props.settings.daily_quotes, todayKey);

  return (
    <>
      <header className="topbar">
        <div className="brand" role="button" tabIndex={0} onClick={props.onGoOverview}>
          <span className="brand-title">{props.settings.title}</span>
          <span className="brand-sub">{props.settings.department} · 指導老師：{props.settings.advisor_name}</span>
        </div>
        <div className="actions">
          <PresenceBar peers={props.onlinePeers} selfEmail={props.user.email} />
          <button type="button" className="btn btn-ghost btn-sm" aria-label="全域快速搜尋" onClick={props.onOpenSearch}><Icon name="search" />搜尋<kbd className="kbd-hint">⌘K</kbd></button>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="開啟個人通知" onClick={props.onOpenNotifications}>
            <Icon name="bell" />通知{props.unreadNotificationCount > 0 ? <span className="pill-tag danger mono" style={{ padding: "1px 6px", fontSize: 11 }}>{props.unreadNotificationCount}</span> : null}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={props.onNewTask}><Icon name="plus" />新增任務</button>
          <TopbarUserMenu user={props.user} mode={props.mode} activeMemberCount={props.activeMemberCount} members={props.members} onExportWeekly={props.onExportWeekly} onOpenBundle={props.onOpenBundle} onSwitchActor={props.onSwitchActor} onOpenPasswordModal={props.onOpenPasswordModal} onLogout={props.onLogout} />
        </div>
      </header>
      <div className="greeting-bar monster-hero-bar">
        <div className="row" style={{ gap: 14, alignItems: "center", minWidth: 0 }}>
          <MonsterAvatarImg email={props.user.email} avatarId={props.avatarId} size={50} className="hero-monster-badge" />
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow" style={{ marginBottom: 2 }}>MONSTER LAB · {props.settings.title}</div>
            <div className="greeting-main">{greetingText}</div>
            {quote.text ? <div className="quote-line">{quote.isSpecial ? <span className="pill-tag good" style={{ marginRight: 8 }}>{props.holiday ? props.holiday.badge : "今日特別里程碑彩蛋"}</span> : null}{quote.text}</div> : null}
          </div>
        </div>
        <div className="stack" style={{ gap: 6, alignItems: "flex-end" }}>
          <div className="monster-roster-strip" aria-label="研究團隊小怪獸成員">
            {props.members.slice(0, 6).map((m) => {
              const peer = props.onlinePeers.find((p) => p.email.toLowerCase() === m.email.toLowerCase());
              const isSelf = m.email.toLowerCase() === props.user.email.toLowerCase();
              return (
                <span key={m.email} className={`roster-chip${peer ? " online" : ""}`} title={`${m.display_name}（${m.nickname}）${peer ? " · 在線中" : ""}`}>
                  <MonsterAvatarImg email={m.email} avatarId={isSelf ? props.avatarId : peer?.avatar_id} size={26} />
                </span>
              );
            })}
          </div>
          <span className="small muted mono">{props.user.display_name} · {props.user.role}</span>
        </div>
      </div>
    </>
  );
}
