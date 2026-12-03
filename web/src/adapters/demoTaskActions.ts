/**
 * @file Pure dataset mutation helpers for DemoRepository tasks and task comments.
 */
import { assertSafeHttpUrl } from "../domain/driveUrl.ts";
import { canEditTask, hasPermission } from "../domain/permissions.ts";
import { findChecklistItemsToSyncFromTask, resolveMeetingActionTask } from "../domain/workSync.ts";
import type { HubDataset, MemberProfile, Phase, Task, TaskComment } from "../domain/types.ts";
import { appendAudit, enqueueOutbox, extractMentions, maybeEnqueueTaskAssignEmail, nextId } from "./demoMutations.ts";
import type { CreateTaskInput } from "./repository.ts";

/**
 * Bidirectional linkage: auto-mark a linked future phase as early-started when an associated task begins active work.
 * @param phases Existing project phases.
 * @param task Created or updated task record.
 * @param actor Active member performing the task change.
 * @returns Updated Phase array.
 */
function syncPhaseEarlyStartFromTask(phases: readonly Phase[], task: Task, actor: MemberProfile): Phase[] {
  if (!task.phase_id || task.archived_at) return [...phases];
  const today = new Date().toISOString().slice(0, 10);
  const checklistUpdates = findChecklistItemsToSyncFromTask(phases, task);
  const syncMap = new Map(checklistUpdates.map((u) => [u.itemId, u.completed]));
  return phases.map((p) => {
    if (p.id !== task.phase_id) return p;
    const early = task.status !== "todo" && p.start_date > today && !p.started_early
      ? { started_early: true, started_by: actor.display_name, started_at: today }
      : {};
    const checklist = syncMap.size
      ? p.checklist.map((c) => (
          syncMap.has(c.id)
            ? {
                ...c,
                completed: syncMap.get(c.id)!,
                completed_by: syncMap.get(c.id)! ? actor.display_name : null,
                completed_at: syncMap.get(c.id)! ? today : null,
              }
            : c
        ))
      : p.checklist;
    return { ...p, ...early, checklist };
  });
}

/**
 * Create a new task, enqueue assignment email if enabled, and append audit log.
 * @param dataset Current dataset.
 * @param actor Authorized member.
 * @param input Task creation fields.
 * @returns Tuple of updated dataset and created Task.
 */
export function applyCreateTask(
  dataset: HubDataset,
  actor: MemberProfile,
  input: CreateTaskInput,
): { readonly next: HubDataset; readonly task: Task } {
  if (!input.title.trim()) throw new Error("任務標題不可為空白。");
  const safeLinks = (input.drive_links ?? []).map((u) => assertSafeHttpUrl(u, "任務附件"));
  const now = new Date().toISOString();
  const task: Task = {
    id: nextId("task"), title: input.title.trim(), description: input.description ?? "",
    status: input.status ?? "todo", priority: input.priority ?? "medium",
    assignees: input.assignees ?? [], tags: input.tags ?? [], due_date: input.due_date ?? null,
    phase_id: input.phase_id ?? null, subtasks: [], drive_links: safeLinks,
    blocked: false, blocked_reason: "", blocked_by_task_ids: input.blocked_by_task_ids ?? [],
    created_by: actor.email, created_at: now, updated_at: now,
  };
  let next = maybeEnqueueTaskAssignEmail({
    ...dataset,
    tasks: [task, ...dataset.tasks],
    phases: syncPhaseEarlyStartFromTask(dataset.phases, task, actor),
  }, task);
  next = appendAudit(next, actor, {
    module: "tasks", action: "create", target_id: task.id, target_title: task.title,
    before_data: null, after_data: { status: task.status, assignees: task.assignees },
    summary: `建立任務「${task.title}」`,
  });
  return { next, task };
}

/**
 * Update a task with ownership/permission checks and Before->After audit diff.
 * @param dataset Current dataset.
 * @param actor Active member profile or null.
 * @param taskId Target task ID.
 * @param patch Partial task fields.
 * @returns Tuple of updated dataset and updated Task.
 */
/**
 * Check whether an update patch is strictly a member claiming an unassigned/other task for themselves.
 * @param existingAssignees Current task assignees.
 * @param patch Update patch fields.
 * @param actorEmail Acting member email.
 * @returns True when patch only adds `actorEmail` to `assignees`.
 */
function isSelfClaimPatch(
  existingAssignees: readonly string[],
  patch: Partial<Task>,
  actorEmail: string,
): boolean {
  if (!patch.assignees || existingAssignees.includes(actorEmail)) return false;
  const keys = Object.keys(patch).filter((k) => k !== "expected_updated_at");
  if (keys.length !== 1 || keys[0] !== "assignees") return false;
  return patch.assignees.length === existingAssignees.length + 1
    && existingAssignees.every((e) => patch.assignees!.includes(e))
    && patch.assignees.includes(actorEmail);
}

/**
 * Update task fields with optimistic locking, dependency checks, and audit logging.
 * @param dataset Current dataset.
 * @param actor Acting member (or null when unauthenticated).
 * @param taskId Target task ID.
 * @param patch Partial task fields.
 * @returns Tuple of updated dataset and updated Task.
 */
export function applyUpdateTask(
  dataset: HubDataset,
  actor: MemberProfile | null,
  taskId: string,
  patch: Partial<Task>,
): { readonly next: HubDataset; readonly task: Task } {
  const existing = dataset.tasks.find((t) => t.id === taskId);
  if (!existing) throw new Error("找不到指定任務。");
  const selfClaim = Boolean(actor)
    && actor!.role !== "advisor"
    && hasPermission(actor, "tasks.edit_own")
    && isSelfClaimPatch(existing.assignees, patch, actor!.email);
  if (!selfClaim && !canEditTask(actor, existing)) throw new Error("權限不足：無法編輯此任務。");
  if (patch.expected_updated_at && patch.expected_updated_at !== existing.updated_at) {
    throw new Error("資料衝突：此任務剛被其他組員更新，請重新整理後再儲存。");
  }
  if (patch.assignees && !selfClaim && !hasPermission(actor, "tasks.assign")) {
    throw new Error("權限不足：未開啟指派負責人 (tasks.assign) 權限。");
  }
  const { expected_updated_at: _ignoreExpected, ...cleanPatch } = patch;
  if (cleanPatch.title !== undefined && !cleanPatch.title.trim()) throw new Error("任務標題不可為空白。");
  const safePatch = cleanPatch.drive_links ? { ...cleanPatch, drive_links: cleanPatch.drive_links.map((u) => assertSafeHttpUrl(u, "任務附件")) } : cleanPatch;
  const updated: Task = { ...existing, ...safePatch, updated_at: new Date().toISOString() };
  const action = patch.status && patch.status !== existing.status ? "status_change" : patch.assignees ? "assign" : "update";
  const meeting_notes = patch.due_date !== undefined
    ? dataset.meeting_notes.map((m) => ({
        ...m,
        action_items: m.action_items.map((a) => (
          resolveMeetingActionTask(a, [updated]) ? { ...a, converted_task_id: updated.id, due_date: updated.due_date } : a
        )),
      }))
    : dataset.meeting_notes;
  let next: HubDataset = {
    ...dataset,
    tasks: dataset.tasks.map((t) => (t.id === taskId ? updated : t)),
    phases: syncPhaseEarlyStartFromTask(dataset.phases, updated, actor!),
    meeting_notes,
  };
  if (patch.assignees && patch.assignees.join(",") !== existing.assignees.join(",")) {
    next = maybeEnqueueTaskAssignEmail(next, updated);
  }
  next = appendAudit(next, actor!, {
    module: "tasks", action, target_id: updated.id, target_title: updated.title,
    before_data: { status: existing.status, assignees: existing.assignees },
    after_data: { status: updated.status, assignees: updated.assignees },
    summary: `更新任務「${updated.title}」(${action})`,
  });
  return { next, task: updated };
}

/**
 * Delete a task and write audit log.
 * @param dataset Current dataset.
 * @param actor Authorized member.
 * @param taskId Target task ID.
 * @returns Updated HubDataset.
 */
export function applyDeleteTask(dataset: HubDataset, actor: MemberProfile, taskId: string): HubDataset {
  const existing = dataset.tasks.find((t) => t.id === taskId);
  if (!existing || existing.archived_at) return dataset;
  const now = new Date().toISOString();
  const tasks = dataset.tasks.map((t) => (t.id === taskId ? { ...t, archived_at: now, archived_by: actor.email, updated_at: now } : t));
  return appendAudit({ ...dataset, tasks }, actor, {
    module: "tasks", action: "delete", target_id: existing.id, target_title: existing.title,
    before_data: { status: existing.status, archived_at: null },
    after_data: { archived_at: now, archived_by: actor.email },
    summary: `歸檔封存任務「${existing.title}」（資料庫保留、介面隱藏）`,
  });
}

/**
 * Add a comment with `@mention` extraction to a task card.
 * @param dataset Current dataset.
 * @param actor Active member.
 * @param input Comment payload (`taskId`, `body`, `attachmentUrl`).
 * @returns Tuple of updated dataset and created TaskComment.
 */
export function applyAddTaskComment(
  dataset: HubDataset,
  actor: MemberProfile,
  input: { readonly taskId: string; readonly body: string; readonly attachmentUrl: string },
): { readonly next: HubDataset; readonly comment: TaskComment } {
  const task = dataset.tasks.find((t) => t.id === input.taskId);
  if (!task) throw new Error("找不到任務。");
  const safeAtt = input.attachmentUrl.trim() ? assertSafeHttpUrl(input.attachmentUrl, "留言附件") : "";
  const mentions = extractMentions(input.body, dataset.member_profiles);
  const comment: TaskComment = {
    id: nextId("cmt"), task_id: input.taskId, author_email: actor.email, author_name: actor.display_name,
    body: input.body.trim(), mentions, attachment_url: safeAtt, created_at: new Date().toISOString(),
  };
  let next: HubDataset = { ...dataset, task_comments: [...dataset.task_comments, comment] };
  if (mentions.length && dataset.email_automation_settings.enabled) {
    next = enqueueOutbox(next, {
      trigger_type: "task_mention", recipients: mentions,
      subject: `${dataset.email_automation_settings.subject_prefix} [留言提及] ${task.title}`,
      body: `${actor.display_name} 提及您：${comment.body}`, status: "queued_demo",
    });
  }
  next = appendAudit(next, actor, {
    module: "tasks", action: "comment", target_id: task.id, target_title: task.title,
    before_data: null, after_data: { body: comment.body, mentions },
    summary: `${actor.display_name} 於任務「${task.title}」留言`,
  });
  return { next, comment };
}
