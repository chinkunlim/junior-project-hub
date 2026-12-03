/**
 * @file Pure dataset mutation helpers for DemoRepository phases: checklist items, blocked / early-start flags, details and ordering.
 */
import { hasPermission } from "../domain/permissions.ts";
import { renumberPhaseTitle } from "../domain/phaseOrder.ts";
import { findTasksToSyncFromChecklist } from "../domain/workSync.ts";
import type { HubDataset, MemberProfile } from "../domain/types.ts";
import { appendAudit, nextId } from "./demoMutations.ts";

/**
 * Toggle a phase checklist item and stamp `completed_by` and `completed_at`.
 * @param dataset Current dataset.
 * @param actor Active member.
 * @param phaseId Phase ID.
 * @param itemId Checklist item ID.
 * @returns Updated HubDataset.
 */
export function applyTogglePhaseItem(
  dataset: HubDataset,
  actor: MemberProfile,
  phaseId: string,
  itemId: string,
): HubDataset {
  let itemTitle = itemId;
  let beforeDone = false;
  let afterDone = false;
  const today = new Date().toISOString().slice(0, 10);
  const phases = dataset.phases.map((p) => (p.id !== phaseId ? p : {
    ...p,
    started_early: p.started_early,
    checklist: p.checklist.map((c) => {
      if (c.id !== itemId) return c;
      itemTitle = c.title;
      beforeDone = c.completed;
      afterDone = !c.completed;
      return { ...c, completed: afterDone, completed_by: afterDone ? actor.display_name : null, completed_at: afterDone ? today : null };
    }),
  })).map((p) => (p.id === phaseId && afterDone && p.start_date > today && !p.started_early
    ? { ...p, started_early: true, started_by: actor.display_name, started_at: today }
    : p));
  const matchedTasks = findTasksToSyncFromChecklist(dataset.tasks, phaseId, itemTitle, afterDone);
  const syncedIds = new Set(matchedTasks.map((t) => t.id));
  const nowIso = new Date().toISOString();
  const tasks = syncedIds.size
    ? dataset.tasks.map((t) => (syncedIds.has(t.id) ? { ...t, status: afterDone ? "done" as const : "todo" as const, updated_at: nowIso } : t))
    : dataset.tasks;
  return appendAudit({ ...dataset, phases, tasks }, actor, {
    module: "phases", action: "check_item", target_id: itemId, target_title: itemTitle,
    before_data: { completed: beforeDone }, after_data: { completed: afterDone, completed_by: afterDone ? actor.display_name : null },
    summary: `${actor.display_name} ${afterDone ? "完成" : "取消完成"}階段細項「${itemTitle}」`,
  });
}

/**
 * Mark or clear blocked state on a project phase.
 * @param dataset Current dataset.
 * @param actor Authorized member.
 * @param phaseId Phase ID.
 * @param blocked Blocked flag.
 * @param reason Blocked reason.
 * @returns Updated HubDataset.
 */
export function applyTogglePhaseBlocked(
  dataset: HubDataset,
  actor: MemberProfile,
  phaseId: string,
  blocked: boolean,
  reason: string,
): HubDataset {
  const target = dataset.phases.find((p) => p.id === phaseId);
  if (!target) return dataset;
  const phases = dataset.phases.map((p) => (p.id === phaseId ? { ...p, blocked, blocked_reason: reason } : p));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "update", target_id: phaseId, target_title: target.title,
    before_data: { blocked: target.blocked }, after_data: { blocked, reason }, summary: `更新階段「${target.title}」卡關狀態`,
  });
}

/**
 * Mark or revert early execution of a future phase for pre-work with audit logging.
 * @param dataset Current dataset.
 * @param actor Active member requesting early phase start.
 * @param phaseId Phase ID.
 * @param started True to mark as early started; false to revert.
 * @returns Updated HubDataset.
 */
export function applyTogglePhaseEarlyStart(
  dataset: HubDataset,
  actor: MemberProfile | null,
  phaseId: string,
  started: boolean,
): HubDataset {
  if (!actor || (!hasPermission(actor, "tasks.edit_own") && !hasPermission(actor, "schedule.manage"))) {
    throw new Error("權限不足：目前角色無法切換階段執行狀態。");
  }
  const target = dataset.phases.find((p) => p.id === phaseId);
  if (!target) return dataset;
  const today = new Date().toISOString().slice(0, 10);
  const nextBy = started ? actor.display_name : null;
  const nextAt = started ? today : null;
  const phases = dataset.phases.map((p) => (
    p.id === phaseId ? { ...p, started_early: started, started_by: nextBy, started_at: nextAt } : p
  ));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases",
    action: "status_change",
    target_id: phaseId,
    target_title: target.title,
    before_data: { started_early: target.started_early, started_by: target.started_by },
    after_data: { started_early: started, started_by: nextBy, started_at: nextAt },
    summary: started
      ? `${actor.display_name} 提前啟動未來階段「${target.title}」進行前置作業`
      : `${actor.display_name} 將階段「${target.title}」恢復為未來階段`,
  });
}

/**
 * Add, rename or delete a phase checklist item.
 * @param dataset Current dataset.
 * @param actor Active member.
 * @param action Checklist operation: add (title), edit (itemId + title) or delete (itemId) on a phase.
 * @returns Updated HubDataset (unchanged when the phase is not found).
 */
export function applyManagePhaseChecklist(
  dataset: HubDataset,
  actor: MemberProfile,
  action: { readonly op: "add"; readonly phaseId: string; readonly title: string }
    | { readonly op: "edit"; readonly phaseId: string; readonly itemId: string; readonly title: string }
    | { readonly op: "delete"; readonly phaseId: string; readonly itemId: string },
): HubDataset {
  const target = dataset.phases.find((p) => p.id === action.phaseId);
  if (!target) return dataset;
  let nextChecklist = [...target.checklist];
  let summary = "";
  if (action.op === "add") {
    const clean = action.title.trim();
    if (!clean) throw new Error("階段細項不可為空白");
    nextChecklist.push({ id: nextId("chk"), title: clean, owner_email: actor.email, completed: false, completed_by: null, completed_at: null });
    summary = `新增階段細項「${clean}」`;
  } else if (action.op === "edit") {
    const clean = action.title.trim();
    if (!clean) throw new Error("階段細項不可為空白");
    nextChecklist = nextChecklist.map((c) => (c.id === action.itemId ? { ...c, title: clean } : c));
    summary = `編輯階段細項「${clean}」`;
  } else {
    const removed = nextChecklist.find((c) => c.id === action.itemId);
    nextChecklist = nextChecklist.filter((c) => c.id !== action.itemId);
    summary = `刪除階段細項「${removed?.title ?? action.itemId}」`;
  }
  const phases = dataset.phases.map((p) => (p.id === action.phaseId ? { ...p, checklist: nextChecklist } : p));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "update", target_id: target.id, target_title: target.title,
    before_data: null, after_data: { op: action.op }, summary,
  });
}

/**
 * Reorder checklist items within a phase and update `order_index`.
 * @param dataset Current HubDataset.
 * @param actor Authorized member.
 * @param phaseId Target phase ID.
 * @param orderedItemIds Checklist item IDs in desired order.
 * @returns Updated HubDataset.
 */
export function applyReorderPhaseChecklist(
  dataset: HubDataset,
  actor: MemberProfile,
  phaseId: string,
  orderedItemIds: readonly string[],
): HubDataset {
  const target = dataset.phases.find((p) => p.id === phaseId);
  if (!target) return dataset;
  const byId = new Map(target.checklist.map((item) => [item.id, item]));
  const nextChecklist = orderedItemIds
    .map((id, idx) => {
      const item = byId.get(id);
      return item ? { ...item, order_index: idx } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  const phases = dataset.phases.map((p) => (p.id === phaseId ? { ...p, checklist: nextChecklist } : p));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "update", target_id: target.id, target_title: target.title,
    before_data: null, after_data: { orderedItemIds }, summary: `調整階段「${target.title}」細項排序`,
  });
}

/**
 * Update a phase's title and deliverables list in Demo Mode.
 * @param dataset Current HubDataset.
 * @param actor Authorized member.
 * @param phaseId Target phase ID.
 * @param title Updated phase title.
 * @param deliverables Updated deliverables list.
 * @returns Updated HubDataset.
 */
export function applyUpdatePhaseDetails(
  dataset: HubDataset,
  actor: MemberProfile,
  phaseId: string,
  title: string,
  deliverables: readonly string[],
): HubDataset {
  const cleanTitle = title.trim();
  if (!cleanTitle) throw new Error("階段名稱不可為空白");
  const target = dataset.phases.find((p) => p.id === phaseId);
  if (!target) return dataset;
  const cleanDeliverables = deliverables.map((d) => d.trim()).filter(Boolean);
  const phases = dataset.phases.map((p) => (
    p.id === phaseId ? { ...p, title: cleanTitle, deliverables: cleanDeliverables } : p
  ));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "update", target_id: target.id, target_title: cleanTitle,
    before_data: { title: target.title, deliverables: target.deliverables },
    after_data: { title: cleanTitle, deliverables: cleanDeliverables },
    summary: `更新階段「${cleanTitle}」名稱與交付項目`,
  });
}

/**
 * Reorder project phases and reassign 1-based `order` values in Demo Mode.
 * @param dataset Current HubDataset.
 * @param actor Authorized member.
 * @param orderedPhaseIds Phase IDs in desired display order.
 * @returns Updated HubDataset.
 */
export function applyReorderPhases(
  dataset: HubDataset,
  actor: MemberProfile,
  orderedPhaseIds: readonly string[],
): HubDataset {
  const byId = new Map(dataset.phases.map((p) => [p.id, p]));
  const phases = orderedPhaseIds
    .map((id, idx) => {
      const p = byId.get(id);
      return p ? { ...p, order: idx + 1, title: renumberPhaseTitle(p.title, idx + 1) } : null;
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);
  if (phases.length !== dataset.phases.length) return dataset;
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "update", target_id: "phases", target_title: "專案階段排序",
    before_data: null, after_data: { orderedPhaseIds }, summary: "調整專案階段順序",
  });
}
