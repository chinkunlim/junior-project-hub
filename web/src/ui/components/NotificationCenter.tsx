/**
 * @file Per-user personal Notification Center modal with category filters, unread counters, and jump navigation.
 */
import { useState } from "react";
import { countUnreadNotifications, type PersonalNotification } from "../../domain/notifications.ts";
import type { MemberProfile } from "../../domain/types.ts";
import { Icon } from "./Icons.tsx";
import { SegmentedControl } from "./SegmentedControl.tsx";
import { EmptyState, ModalShell } from "./UiStates.tsx";

type NotifTab = "all" | "unread" | "tasks" | "collab";

/**
 * Filter personal notifications according to the active segmented tab.
 * @param items Complete PersonalNotification list for the user.
 * @param tab Active filter tab.
 * @returns Filtered PersonalNotification array.
 */
function filterNotifications(items: readonly PersonalNotification[], tab: NotifTab): PersonalNotification[] {
  if (tab === "unread") return items.filter((n) => !n.isRead);
  if (tab === "tasks") return items.filter((n) => n.category === "mention" || n.category === "task_alert" || n.category === "task_assigned");
  if (tab === "collab") return items.filter((n) => n.category === "discussion" || n.category === "announcement" || n.category === "meeting");
  return [...items];
}

/**
 * Render one clickable personal notification card with read toggle.
 * @param props Notification item, jump handler, and mark-read handler.
 * @returns Notification card JSX.
 */
function NotificationRowCard(props: {
  readonly item: PersonalNotification;
  readonly onSelect: () => void;
  readonly onMarkRead: () => void;
}) {
  return (
    <div
      className="subcard stack"
      style={{
        gap: 6,
        opacity: props.item.isRead ? 0.72 : 1,
        borderLeft: props.item.isRead ? undefined : "3px solid var(--accent)",
      }}
    >
      <div className="row" style={{ justifyContent: "space-between", fontSize: 12 }}>
        <div className="row" style={{ gap: 6 }}>
          <span className={`pill-tag ${props.item.tone}`}>{props.item.categoryLabel}</span>
          {!props.item.isRead ? <span className="pill-tag danger">未讀</span> : null}
        </div>
        <span className="mono muted">{props.item.created_at.slice(0, 16).replace("T", " ")}</span>
      </div>
      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{props.item.title}</div>
      <div className="small muted">{props.item.body}</div>
      <div className="row" style={{ justifyContent: "flex-end", gap: 6 }}>
        {!props.item.isRead ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={props.onMarkRead}>
            標記已讀
          </button>
        ) : null}
        <button type="button" className="btn btn-soft btn-sm" onClick={props.onSelect}>
          前往查看
        </button>
      </div>
    </div>
  );
}

/**
 * Render the modal Notification Center tailored to the currently signed-in member.
 * @param props Open state, member profile, notifications list, and read/navigation callbacks.
 * @returns NotificationCenter modal JSX.
 */
export function NotificationCenter(props: {
  readonly open: boolean;
  readonly user: MemberProfile;
  readonly notifications: readonly PersonalNotification[];
  readonly onClose: () => void;
  readonly onSelectItem: (item: PersonalNotification) => void;
  readonly onMarkRead: (id: string) => void;
  readonly onMarkAllRead: () => void;
}) {
  const [tab, setTab] = useState<NotifTab>("all");
  const unread = countUnreadNotifications(props.notifications);
  const visible = filterNotifications(props.notifications, tab);

  return (
    <ModalShell open={props.open} title={`${props.user.nickname || props.user.display_name} 的個人通知中心`} onClose={props.onClose}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { id: "all", label: `全部 (${props.notifications.length})` },
              { id: "unread", label: `未讀 (${unread})` },
              { id: "tasks", label: "提及與任務" },
              { id: "collab", label: "討論與公告" },
            ]}
          />
          {unread > 0 ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={props.onMarkAllRead}>
              <Icon name="check" />
              全部標記已讀
            </button>
          ) : null}
        </div>

        <div className="stack" style={{ gap: 8, maxHeight: "58vh", overflowY: "auto" }}>
          {visible.length ? (
            visible.map((item) => (
              <NotificationRowCard
                key={item.id}
                item={item}
                onSelect={() => props.onSelectItem(item)}
                onMarkRead={() => props.onMarkRead(item.id)}
              />
            ))
          ) : (
            <EmptyState title="目前沒有相關未讀通知" description="與你有關的 @提及、任務期限、階段討論回覆與公告都會即時匯集在這裡。" />
          )}
        </div>
      </div>
    </ModalShell>
  );
}
