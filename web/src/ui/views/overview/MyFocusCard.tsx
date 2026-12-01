/**
 * @file Personalized "My Focus" overview card highlighting the signed-in member's urgent tasks and unread alerts.
 */
import { buildUserNotifications, countUnreadNotifications } from "../../../domain/notifications.ts";
import type { HubDataset, MemberProfile } from "../../../domain/types.ts";

/**
 * Render focused daily action list for the signed-in member at top of Overview.
 * @param props Active dataset, signed-in member profile, today date, and navigation handlers.
 * @returns Personalized focus card JSX.
 */
export function MyFocusCard(props: {
  readonly dataset: HubDataset;
  readonly user: MemberProfile;
  readonly readNotificationIds: readonly string[];
  readonly todayDate: string;
  readonly onOpenTask: (taskId: string) => void;
  readonly onOpenTasks: () => void;
  readonly onOpenNotifications: () => void;
}) {
  const myPending = props.dataset.tasks
    .filter((t) => t.status !== "done" && t.assignees.includes(props.user.email))
    .sort((a, b) => (a.due_date || "9999-12-31").localeCompare(b.due_date || "9999-12-31"));
  const urgentTasks = myPending.slice(0, 3);
  const myBlockedCount = myPending.filter((t) => t.blocked || (t.blocked_by_task_ids ?? []).length > 0).length;
  const unreadCount = countUnreadNotifications(
    buildUserNotifications(props.dataset, props.user, props.readNotificationIds, props.todayDate),
  );

  return (
    <div className="card stack" style={{ marginBottom: "var(--s5)" }}>
      <div className="card-head" style={{ marginBottom: 4 }}>
        <div>
          <div className="eyebrow">我的今日焦點 · MY FOCUS</div>
          <div className="h2">
            {props.user.nickname} 目前有 {myPending.length} 項進行中/待辦任務
            {myBlockedCount > 0 ? ` · ${myBlockedCount} 項卡關待排除` : ""}
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-soft btn-sm" onClick={props.onOpenNotifications}>
            未讀通知 ({unreadCount})
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={props.onOpenTasks}>
            前往任務看板
          </button>
        </div>
      </div>

      {urgentTasks.length > 0 ? (
        <div className="grid-3">
          {urgentTasks.map((t) => {
            const overdue = Boolean(t.due_date && t.due_date < props.todayDate);
            return (
              <button
                key={t.id}
                type="button"
                className={`subcard stack${overdue ? " focus-overdue" : ""}`}
                style={{ textAlign: "left", cursor: "pointer", gap: 4 }}
                onClick={() => props.onOpenTask(t.id)}
              >
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t.title}</div>
                <div className="small muted mono">
                  {t.due_date ? `截止 ${t.due_date}` : "未設定截止日"}{overdue ? <strong className="focus-overdue-tag"> · 已逾期</strong> : ""}{t.blocked ? " · 卡關中" : ""}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="subcard small muted">太棒了，目前沒有指派給您的未完成任務！</div>
      )}
    </div>
  );
}
