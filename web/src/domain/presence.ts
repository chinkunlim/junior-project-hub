/**
 * @file Pure domain helpers for real-time online presence and active editing conflict detection.
 */
import type { RoleType } from "./types.ts";

export interface PresenceMember {
  readonly session_id: string;
  readonly email: string;
  readonly display_name: string;
  readonly nickname: string;
  readonly role: RoleType;
  readonly avatar_id?: string;
  readonly view: string;
  readonly view_label: string;
  readonly editing_target_id: string | null;
  readonly editing_target_title: string | null;
  readonly last_seen_at: number;
}

export const VIEW_LABELS: Record<string, string> = Object.freeze({
  overview: "總覽與圖表",
  tasks: "任務看板",
  schedule: "甘特與日程",
  meetings: "會議與討論",
  resources: "Drive 資源庫",
  audit: "Audit Log",
  admin: "Admin 設定中心",
  customize: "個人化外觀",
});

/**
 * Filter out stale presence heartbeats older than TTL and deduplicate by email keeping the newest active session.
 * @param entries Raw presence records across tabs/sessions.
 * @param nowMs Current epoch milliseconds.
 * @param ttlMs Maximum age before session expires (default 30s).
 * @returns Deduplicated active PresenceMember array sorted by newest activity.
 */
export function pruneStalePresence(
  entries: readonly PresenceMember[],
  nowMs: number,
  ttlMs = 30_000,
): PresenceMember[] {
  const byEmail = new Map<string, PresenceMember>();
  for (const item of entries) {
    if (!item.email || nowMs - item.last_seen_at > ttlMs) continue;
    const key = item.email.toLowerCase();
    const prev = byEmail.get(key);
    if (!prev || item.last_seen_at >= prev.last_seen_at) byEmail.set(key, item);
  }
  return Array.from(byEmail.values()).sort((a, b) => b.last_seen_at - a.last_seen_at);
}

/**
 * Find other online team members currently viewing or editing the same item ID.
 * @param peers Active online members.
 * @param targetId Current task, phase, or discussion ID.
 * @param selfEmail Signed-in user email to exclude from conflict warnings.
 * @returns Peers currently focused on the same `targetId`.
 */
export function findPeersEditingTarget(
  peers: readonly PresenceMember[],
  targetId: string | null | undefined,
  selfEmail: string,
): PresenceMember[] {
  if (!targetId) return [];
  const selfKey = selfEmail.toLowerCase();
  return peers.filter((p) => p.editing_target_id === targetId && p.email.toLowerCase() !== selfKey);
}
