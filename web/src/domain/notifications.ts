/**
 * @file Personalized notification aggregator surfacing mentions, due/assigned tasks, open phase discussions, announcements, and meetings per user.
 */
import { filterActiveDataset } from "./archive.ts";
import { toUtcDayMs } from "./calendar.ts";
import type { HubDataset, MemberProfile } from "./types.ts";

export type NotificationCategory = "mention" | "task_alert" | "task_assigned" | "discussion" | "announcement" | "meeting";
export type NotificationTargetView = "tasks" | "schedule" | "meetings" | "overview" | "resources";

export interface PersonalNotification {
  readonly id: string;
  readonly category: NotificationCategory;
  readonly categoryLabel: string;
  readonly tone: "danger" | "warn" | "good" | "";
  readonly title: string;
  readonly body: string;
  readonly created_at: string;
  readonly targetView: NotificationTargetView;
  readonly targetId?: string;
  readonly subTab?: string;
  readonly isRead: boolean;
}

const TONE_RANK: Record<PersonalNotification["tone"], number> = { danger: 0, warn: 1, good: 2, "": 3 };

/**
 * Collect `@mention` comment notifications targeting the signed-in member on active tasks.
 * @param ds Active filtered dataset.
 * @param user Signed-in MemberProfile.
 * @param readSet Set of read notification IDs.
 * @returns Mention notifications array.
 */
function collectMentionNotifications(
  ds: HubDataset,
  user: MemberProfile,
  readSet: ReadonlySet<string>,
): PersonalNotification[] {
  const email = user.email.toLowerCase();
  const activeTaskIds = new Set(ds.tasks.map((t) => t.id));
  const out: PersonalNotification[] = [];
  for (const c of ds.task_comments) {
    if (!activeTaskIds.has(c.task_id) || c.author_email.toLowerCase() === email) continue;
    const hitEmail = c.mentions.some((m) => m.toLowerCase() === email);
    const hitName = (user.nickname && c.body.includes(`@${user.nickname}`)) || c.body.includes(`@${user.display_name}`);
    if (!hitEmail && !hitName) continue;
    const taskTitle = ds.tasks.find((t) => t.id === c.task_id)?.title ?? "任務留言";
    const id = `notif-mention-${c.id}`;
    out.push({
      id,
      category: "mention",
      categoryLabel: "@提及你",
      tone: "warn",
      title: `${c.author_name} 在「${taskTitle}」提及了你`,
      body: c.body,
      created_at: c.created_at,
      targetView: "tasks",
      targetId: c.task_id,
      isRead: readSet.has(id),
    });
  }
  return out;
}

/**
 * Determine whether a task's upstream dependencies have all finished so downstream assignee is unblocked.
 * @param ds Active filtered dataset.
 * @param task Task record to inspect.
 * @returns True when task has `blocked_by_task_ids` and every upstream dependency is `done`.
 */
function hasUnblockedDependencies(ds: HubDataset, task: HubDataset["tasks"][number]): boolean {
  const deps = task.blocked_by_task_ids ?? [];
  if (!deps.length) return false;
  return deps.every((depId) => ds.tasks.find((other) => other.id === depId)?.status === "done");
}

/**
 * Collect blocked, overdue, due-soon, or newly assigned task alerts for the signed-in member.
 * @param ds Active filtered dataset.
 * @param user Signed-in MemberProfile.
 * @param readSet Set of read notification IDs.
 * @param todayDate Reference date YYYY-MM-DD.
 * @returns Task notifications array.
 */
function collectTaskNotifications(
  ds: HubDataset,
  user: MemberProfile,
  readSet: ReadonlySet<string>,
  todayDate: string,
): PersonalNotification[] {
  const email = user.email.toLowerCase();
  const todayMs = toUtcDayMs(todayDate);
  const out: PersonalNotification[] = [];
  for (const t of ds.tasks) {
    if (t.status === "done" || !t.assignees.some((a) => a.toLowerCase() === email)) continue;
    const daysLeft = t.due_date ? Math.round((toUtcDayMs(t.due_date) - todayMs) / 86_400_000) : null;
    const unblocked = t.status === "todo" && hasUnblockedDependencies(ds, t);
    const isUrgent = t.blocked || unblocked || (daysLeft !== null && daysLeft <= 3);
    const id = `notif-task-${t.id}-${unblocked ? "unblocked" : isUrgent ? "urgent" : "assigned"}`;
    const body = t.blocked
      ? `任務卡關：${t.blocked_reason || "等待處理"}`
      : unblocked
        ? "前置任務已全部完成，此任務可以接續推進！"
        : daysLeft !== null && daysLeft < 0
          ? `已逾期 ${Math.abs(daysLeft)} 天（截止 ${t.due_date}）`
          : daysLeft !== null && daysLeft <= 3
            ? `距離截止僅剩 ${daysLeft} 天（${t.due_date}）`
            : `目前狀態：${t.status} · 截止日 ${t.due_date || "未定"}`;
    out.push({
      id,
      category: isUrgent ? "task_alert" : "task_assigned",
      categoryLabel: unblocked ? "前置解鎖" : isUrgent ? "緊急待辦" : "指派給你",
      tone: t.blocked || (daysLeft !== null && daysLeft < 0) ? "danger" : unblocked ? "good" : isUrgent ? "warn" : "",
      title: t.title,
      body,
      created_at: t.updated_at || t.created_at,
      targetView: "tasks",
      targetId: t.id,
      isRead: readSet.has(id),
    });
  }
  return out;
}

/**
 * Collect open phase/thread discussions relevant to the member's phases or participation.
 * @param ds Active filtered dataset.
 * @param user Signed-in MemberProfile.
 * @param readSet Set of read notification IDs.
 * @returns Discussion notifications array.
 */
function collectDiscussionNotifications(
  ds: HubDataset,
  user: MemberProfile,
  readSet: ReadonlySet<string>,
): PersonalNotification[] {
  const email = user.email.toLowerCase();
  const userPhaseIds = new Set<string>();
  for (const ph of ds.phases) {
    if (ph.checklist.some((c) => c.owner_email.toLowerCase() === email)) userPhaseIds.add(ph.id);
  }
  for (const t of ds.tasks) {
    if (t.phase_id && t.assignees.some((a) => a.toLowerCase() === email)) userPhaseIds.add(t.phase_id);
  }
  const out: PersonalNotification[] = [];
  for (const d of ds.discussions) {
    if (d.status !== "open") continue;
    const relevant = (d.phase_id && userPhaseIds.has(d.phase_id)) || d.author_email.toLowerCase() === email || d.replies.length > 0;
    if (!relevant) continue;
    const latest = d.replies[d.replies.length - 1];
    const stamp = latest?.created_at || d.created_at;
    const id = `notif-disc-${d.id}-${d.replies.length}`;
    out.push({
      id,
      category: "discussion",
      categoryLabel: "階段討論待解決",
      tone: "warn",
      title: d.title,
      body: latest ? `最新回覆（${latest.author_name}）：${latest.body}` : `尚有 ${d.items.length} 項議題待解決`,
      created_at: stamp,
      targetView: d.phase_id ? "schedule" : "meetings",
      targetId: d.phase_id ?? d.id,
      subTab: d.phase_id ? undefined : "discussions",
      isRead: readSet.has(id),
    });
  }
  return out;
}

/**
 * Collect active pinned announcements and next upcoming advisor meeting reminders.
 * @param ds Active filtered dataset.
 * @param readSet Set of read notification IDs.
 * @param todayDate Reference date YYYY-MM-DD.
 * @returns Announcement and meeting notifications array.
 */
function collectAnnouncementAndMeetingNotifications(
  ds: HubDataset,
  readSet: ReadonlySet<string>,
  todayDate: string,
): PersonalNotification[] {
  const out: PersonalNotification[] = [];
  for (const ann of ds.announcements) {
    if (!ann.is_pinned) continue;
    const id = `notif-ann-${ann.id}`;
    out.push({
      id,
      category: "announcement",
      categoryLabel: "置頂公告",
      tone: "good",
      title: ann.title,
      body: ann.body,
      created_at: ann.created_at,
      targetView: "meetings",
      targetId: ann.id,
      subTab: "announcements",
      isRead: readSet.has(id),
    });
  }
  const nextAdv = ds.schedule_events.find((e) => e.event_type === "advisor_meeting" && e.status === "upcoming" && e.start_at.slice(0, 10) >= todayDate);
  if (nextAdv) {
    const id = `notif-adv-${nextAdv.id}`;
    const done = nextAdv.checklist.filter((c) => c.done).length;
    out.push({
      id,
      category: "meeting",
      categoryLabel: "老師 Meeting",
      tone: "warn",
      title: nextAdv.title,
      body: `${nextAdv.start_at.slice(0, 16).replace("T", " ")} · 會前清單 ${done}/${nextAdv.checklist.length}`,
      created_at: nextAdv.start_at,
      targetView: "schedule",
      targetId: nextAdv.id,
      isRead: readSet.has(id),
    });
  }
  return out;
}

/**
 * Build a sorted, personalized feed of active workspace notifications relevant to a member.
 * @param dataset Complete HubDataset snapshot.
 * @param user Currently signed-in MemberProfile.
 * @param readIds Persisted read notification IDs for this user.
 * @param todayDate Reference date in YYYY-MM-DD format.
 * @returns Ordered PersonalNotification list (unread & urgent items first).
 */
export function buildUserNotifications(
  dataset: HubDataset,
  user: MemberProfile,
  readIds: readonly string[],
  todayDate: string,
): PersonalNotification[] {
  const ds = filterActiveDataset(dataset);
  const readSet = new Set(readIds);
  const items = [
    ...collectMentionNotifications(ds, user, readSet),
    ...collectTaskNotifications(ds, user, readSet, todayDate),
    ...collectDiscussionNotifications(ds, user, readSet),
    ...collectAnnouncementAndMeetingNotifications(ds, readSet, todayDate),
  ];
  return items.sort((a, b) => {
    if (a.isRead !== b.isRead) return Number(a.isRead) - Number(b.isRead);
    if (TONE_RANK[a.tone] !== TONE_RANK[b.tone]) return TONE_RANK[a.tone] - TONE_RANK[b.tone];
    return b.created_at.localeCompare(a.created_at);
  });
}

/**
 * Count how many notifications remain unread in the user's feed.
 * @param items Built PersonalNotification array.
 * @returns Count of unread notifications.
 */
export function countUnreadNotifications(items: readonly PersonalNotification[]): number {
  return items.filter((n) => !n.isRead).length;
}
