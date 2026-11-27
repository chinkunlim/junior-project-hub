/**
 * @file Additional pure collaboration dataset mutations: archive restore, read acknowledgements, advisor reviews, and task linking.
 */
import { hasPermission } from "../domain/permissions.ts";
import type { HubDataset, MemberProfile } from "../domain/types.ts";
import { appendAudit } from "./demoMutations.ts";

/**
 * Restore a soft-deleted task, announcement, or resource back to active status with audit logging.
 * @param dataset Current dataset.
 * @param actor Active member requesting restoration.
 * @param entity Target collection (`tasks` | `announcements` | `resources`).
 * @param id Target record ID.
 * @returns Updated HubDataset with cleared archive metadata.
 */
export function applyRestoreArchivedItem(
  dataset: HubDataset,
  actor: MemberProfile,
  entity: "tasks" | "announcements" | "resources",
  id: string,
): HubDataset {
  const perm = entity === "tasks" ? "tasks.delete" : entity === "announcements" ? "announcements.pin_or_delete_any" : "resources.manage";
  if (!hasPermission(actor, perm) && !hasPermission(actor, "settings.manage")) {
    throw new Error("權限不足：無法還原已歸檔封存的項目。");
  }
  const title = dataset[entity].find((r) => r.id === id)?.title ?? id;
  const nextList = dataset[entity].map((row) => (row.id === id ? { ...row, archived_at: null, archived_by: null } : row));
  return appendAudit({ ...dataset, [entity]: nextList }, actor, {
    module: entity,
    action: "restore",
    target_id: id,
    target_title: title,
    before_data: { archived_at: "archived" },
    after_data: { archived_at: null },
    summary: `${actor.display_name} 還原已封存${entity === "tasks" ? "任務" : entity === "announcements" ? "公告" : "資源"}「${title}」`,
  });
}

/**
 * Record idempotent read acknowledgement by active member on an announcement or meeting note.
 * @param dataset Current dataset.
 * @param actor Active member clicking acknowledge.
 * @param entity Target collection (`announcements` | `meeting_notes`).
 * @param id Record ID.
 * @returns Updated HubDataset with actor email appended once to `acknowledged_by`.
 */
export function applyAcknowledgeItem(
  dataset: HubDataset,
  actor: MemberProfile,
  entity: "announcements" | "meeting_notes",
  id: string,
): HubDataset {
  const target = dataset[entity].find((r) => r.id === id);
  if (!target) return dataset;
  const prev = target.acknowledged_by ?? [];
  if (prev.includes(actor.email)) return dataset;
  const nextAck = [...prev, actor.email];
  const nextRows = dataset[entity].map((r) => (r.id === id ? { ...r, acknowledged_by: nextAck } : r));
  return appendAudit({ ...dataset, [entity]: nextRows }, actor, {
    module: entity,
    action: "acknowledge",
    target_id: id,
    target_title: target.title,
    before_data: { acknowledged_count: prev.length },
    after_data: { acknowledged_count: nextAck.length },
    summary: `${actor.display_name} 已詳閱確認「${target.title}」`,
  });
}

/**
 * Submit advisor/admin review status and feedback note on a phase or meeting note.
 * @param dataset Current dataset.
 * @param actor Signed-in advisor or admin profile.
 * @param entity Target collection (`phases` | `meeting_notes`).
 * @param id Target phase or meeting note ID.
 * @param status Review verdict (`approved` | `changes_requested`).
 * @param note Review feedback text.
 * @returns Updated HubDataset with audit trail.
 */
export function applyAdvisorReview(
  dataset: HubDataset,
  actor: MemberProfile,
  entity: "phases" | "meeting_notes",
  id: string,
  status: "approved" | "changes_requested",
  note: string,
): HubDataset {
  if (actor.role !== "advisor" && actor.role !== "admin") {
    throw new Error("權限不足：僅指導老師或隊長可送出審閱結果。");
  }
  const target = dataset[entity].find((r) => r.id === id);
  if (!target) throw new Error("找不到審閱目標。");
  const nextRows = dataset[entity].map((r) => (
    r.id === id ? { ...r, advisor_review_status: status, advisor_review_note: note.trim() } : r
  ));
  return appendAudit({ ...dataset, [entity]: nextRows }, actor, {
    module: entity,
    action: "advisor_review",
    target_id: id,
    target_title: target.title,
    before_data: { status: target.advisor_review_status ?? "pending" },
    after_data: { status, note: note.trim() },
    summary: `${actor.display_name} 審閱「${target.title}」：${status === "approved" ? "核可通過" : "需修訂"}`,
  });
}
