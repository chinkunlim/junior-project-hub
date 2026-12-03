/**
 * @file Additional pure collaboration dataset mutations: archive restore, read acknowledgements, advisor reviews, and task linking.
 */
import { hasPermission } from "../domain/permissions.ts";
import type { PublishBundlePayload, PublishBundleResult } from "../domain/publishBundle.ts";
import { computeWorkReconcilePlan } from "../domain/workSync.ts";
import type { HubDataset, MemberProfile } from "../domain/types.ts";
import { applyCreateAnnouncement, applyCreateDiscussion, applyCreateEvent, applyCreateMeeting, applyCreateResource } from "./demoCollabActions.ts";
import { appendAudit } from "./demoMutations.ts";
import { applyCreateTask } from "./demoTaskActions.ts";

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

/**
 * Update start and end dates of a Gantt phase with validation and audit trail.
 * @param dataset Current dataset.
 * @param actor Authorized member profile (`schedule.manage`).
 * @param phaseId Target phase ID.
 * @param startDate YYYY-MM-DD start date.
 * @param endDate YYYY-MM-DD end date.
 * @returns Updated HubDataset.
 */
export function applyUpdatePhaseDates(
  dataset: HubDataset,
  actor: MemberProfile,
  phaseId: string,
  startDate: string,
  endDate: string,
): HubDataset {
  if (!startDate || !endDate || startDate > endDate) throw new Error("日期範圍錯誤：開始日不得晚於結束日。");
  const target = dataset.phases.find((p) => p.id === phaseId);
  if (!target) throw new Error("找不到指定專題階段。");
  const phases = dataset.phases.map((p) => (p.id === phaseId ? { ...p, start_date: startDate, end_date: endDate } : p));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "schedule",
    action: "update",
    target_id: phaseId,
    target_title: target.title,
    before_data: { start_date: target.start_date, end_date: target.end_date },
    after_data: { start_date: startDate, end_date: endDate },
    summary: `${actor.display_name} 調整階段「${target.title}」時程為 ${startDate} ~ ${endDate}`,
  });
}

/**
 * Apply a multi-entity AI publish bundle atomically in Demo Mode with full audit trail.
 * @param dataset Current dataset.
 * @param actor Signed-in member triggering import.
 * @param bundle Validated PublishBundlePayload.
 * @returns Updated HubDataset and imported item counts summary.
 */
export function applyPublishBundle(
  dataset: HubDataset,
  actor: MemberProfile,
  bundle: PublishBundlePayload,
): { readonly next: HubDataset; readonly result: PublishBundleResult } {
  let next = dataset;
  const createdAnns: string[] = [];
  const createdTasks: string[] = [];
  const createdRes: string[] = [];
  for (const a of bundle.announcements) { const r = applyCreateAnnouncement(next, actor, { title: a.title, body: a.body, category: a.category ?? "一般通知", is_pinned: a.is_pinned }); next = r.next; createdAnns.push(r.ann.id); }
  for (const m of bundle.meeting_notes) next = applyCreateMeeting(next, actor, { meeting_type: m.meeting_type ?? "team", title: m.title, meeting_date: m.meeting_date ?? new Date().toISOString().slice(0, 10), attendees: m.attendees ?? [], summary: m.summary, advisor_feedback: m.advisor_feedback, action_items: (m.action_items ?? []).map((it, idx) => ({ id: `act-${Date.now()}-${idx}`, title: it.title, assignee_email: it.assignee_email ?? "", due_date: it.due_date ?? null })) }).next;
  for (const t of bundle.tasks) { const r = applyCreateTask(next, actor, { title: t.title, description: t.description, priority: t.priority, assignees: t.assignees, due_date: t.due_date, phase_id: t.phase_id, tags: t.tags }); next = r.next; createdTasks.push(r.task.id); }
  for (const d of bundle.discussions) next = applyCreateDiscussion(next, actor, d.title, d.items ?? [], d.phase_id ?? null).next;
  for (const r of bundle.resources) { const resItem = applyCreateResource(next, actor, { title: r.title, url: r.url, category: r.category, description: r.description }); next = resItem.next; createdRes.push(resItem.item.id); }
  for (const ev of bundle.schedule_events) next = applyCreateEvent(next, actor, { event_type: ev.event_type ?? "milestone", title: ev.title, start_at: ev.start_at, end_at: ev.end_at, location_or_meet: ev.location_or_meet ?? "", agenda: ev.agenda }).next;
  const phases = next.phases.map((p) => { const upd = bundle.phase_updates.find((u) => u.phase_id === p.id); return upd ? { ...p, ...upd } : p; });
  next = appendAudit({ ...next, phases }, actor, { module: "bundle", action: "create", target_id: bundle.bundle_title, target_title: bundle.bundle_title, before_data: null, after_data: { tasks: bundle.tasks.length, announcements: bundle.announcements.length }, summary: `${actor.display_name} 匯入 AI 批次發佈包「${bundle.bundle_title}」` });
  return { next, result: { bundle_title: bundle.bundle_title, announcements: bundle.announcements.length, meeting_notes: bundle.meeting_notes.length, tasks: bundle.tasks.length, phase_updates: bundle.phase_updates.length, discussions: bundle.discussions.length, resources: bundle.resources.length, schedule_events: bundle.schedule_events.length, created_ids: { tasks: createdTasks, announcements: createdAnns, resources: createdRes } } };
}

/**
 * Scan and link unlinked meeting action items, discussions, and phase checklists to matching active tasks.
 * @param dataset Current dataset.
 * @param actor Active member running reconciliation.
 * @returns Updated dataset (or null when already synced) and reconciled counts.
 */
export function applyReconcileDemoWorkLinks(
  dataset: HubDataset,
  actor: MemberProfile,
): { readonly next: HubDataset | null; readonly counts: { readonly meetings: number; readonly discussions: number; readonly checklists: number } } {
  const plan = computeWorkReconcilePlan(dataset);
  const counts = {
    meetings: plan.meetingPatches.length,
    discussions: plan.discussionPatches.length,
    checklists: plan.checklistPatches.length,
  };
  if (counts.meetings + counts.discussions + counts.checklists === 0) return { next: null, counts };

  const meetingMap = new Map(plan.meetingPatches.map((m) => [m.meetingId, m.nextActionItems]));
  const discMap = new Map(plan.discussionPatches.map((d) => [d.discussionId, d.nextConvertedTaskIds]));
  const chkMap = new Map(plan.checklistPatches.map((c) => [c.itemId, c.nextCompleted]));
  const today = new Date().toISOString().slice(0, 10);

  const patched: HubDataset = {
    ...dataset,
    meeting_notes: dataset.meeting_notes.map((m) => (meetingMap.has(m.id) ? { ...m, action_items: [...meetingMap.get(m.id)!] } : m)),
    discussions: dataset.discussions.map((d) => (discMap.has(d.id) ? { ...d, converted_task_ids: [...discMap.get(d.id)!] } : d)),
    phases: dataset.phases.map((p) => ({
      ...p,
      checklist: p.checklist.map((c) => {
        if (!chkMap.has(c.id)) return c;
        const nextDone = chkMap.get(c.id)!;
        return { ...c, completed: nextDone, completed_by: nextDone ? actor.display_name : null, completed_at: nextDone ? today : null };
      }),
    })),
  };
  const next = appendAudit(patched, actor, {
    module: "tasks", action: "reconcile_links", target_id: "work_sync", target_title: "跨模組工作連動對齊",
    before_data: null, after_data: counts,
    summary: `自動補齊連動：會議待辦 ${counts.meetings} 筆、討論 ${counts.discussions} 筆、階段細項 ${counts.checklists} 筆`,
  });
  return { next, counts };
}
