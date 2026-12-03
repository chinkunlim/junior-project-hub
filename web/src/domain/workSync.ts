/**
 * @file Pure domain helpers for bidirectional Task <-> Phase Checklist sync and deduplicated Meeting/Discussion task linking.
 */
import { createLogger } from "../config/logger.ts";
import type { Discussion, MeetingActionItem, MeetingNote, Phase, Task } from "./types.ts";

const logger = createLogger("domain/workSync");

/**
 * Normalize a work item or task title for cross-module matching.
 * Strips leading numbering/checkbox prefixes, collapses whitespace, and lowercases ASCII.
 * @param title Raw title text.
 * @returns Normalized comparison string.
 */
export function normalizeWorkTitle(title: string): string {
  return title
    .trim()
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/：/g, ":")
    .replace(/^(\[[ xX]\]|\d+[.)、])\s*/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Extract the core topic phrase by stripping leading MM/DD date tags and common action verbs.
 * @param title Raw or normalized title.
 * @returns Core phrase for fuzzy containment matching.
 */
function extractCoreWorkTitle(title: string): string {
  return normalizeWorkTitle(title)
    .replace(/^\d{1,2}\/\d{1,2}\s+/, "")
    .replace(/^(繳交|撰寫|完成|確認|整理|準備|執行|處理)\s*/, "")
    .trim();
}

/**
 * Find an active (non-archived) task matching `title`, optionally scoped to a specific `phaseId`.
 * Matches exact normalized title first, then falls back to core-phrase containment (>= 4 chars).
 * @param tasks All tasks in the workspace.
 * @param title Target work item title.
 * @param phaseId Optional phase ID to scope the search.
 * @returns Matching active Task or undefined.
 */
export function findMatchingTask(
  tasks: readonly Task[],
  title: string,
  phaseId?: string | null,
): Task | undefined {
  const key = normalizeWorkTitle(title);
  if (!key) return undefined;
  const scoped = tasks.filter((t) => !t.archived_at && (phaseId === undefined || t.phase_id === phaseId));
  const exact = scoped.find((t) => normalizeWorkTitle(t.title) === key);
  if (exact) return exact;

  const core = extractCoreWorkTitle(title);
  if (core.length < 4) return undefined;
  return scoped.find((t) => {
    const tNorm = normalizeWorkTitle(t.title);
    const tCore = extractCoreWorkTitle(t.title);
    return tNorm.includes(core) || (tCore.length >= 4 && key.includes(tCore));
  });
}

/**
 * Resolve the linked active task for a meeting action item, checking explicit ID first then normalized title.
 * @param item Meeting action item record.
 * @param tasks All workspace tasks.
 * @returns Linked active Task or undefined.
 */
export function resolveMeetingActionTask(
  item: MeetingActionItem,
  tasks: readonly Task[],
): Task | undefined {
  if (item.converted_task_id) {
    const byId = tasks.find((t) => !t.archived_at && t.id === item.converted_task_id);
    if (byId) return byId;
  }
  return findMatchingTask(tasks, item.title);
}

/**
 * Resolve the linked active task for a discussion decision item.
 * @param itemText Discussion item text.
 * @param linkedTasks Tasks already referenced by `discussion.converted_task_ids`.
 * @param allTasks All workspace tasks.
 * @returns Linked active Task or undefined.
 */
export function resolveDiscussionItemTask(
  itemText: string,
  linkedTasks: readonly Task[],
  allTasks: readonly Task[],
): Task | undefined {
  return findMatchingTask(linkedTasks, itemText) ?? findMatchingTask(allTasks, itemText);
}

/**
 * Resolve the linked active task for a phase checklist item within the same phase.
 * @param phaseId Phase ID.
 * @param itemTitle Checklist item title.
 * @param tasks All workspace tasks.
 * @returns Matching active Task in that phase, or undefined.
 */
export function resolvePhaseChecklistTask(
  phaseId: string,
  itemTitle: string,
  tasks: readonly Task[],
): Task | undefined {
  return findMatchingTask(tasks, itemTitle, phaseId);
}

/**
 * Find phase checklist items that should be synced when a task's status or phase changes.
 * @param phases Current project phases.
 * @param task Updated task record.
 * @returns List of `{ phaseId, itemId, completed }` updates to apply.
 */
export function findChecklistItemsToSyncFromTask(
  phases: readonly Phase[],
  task: Task,
): readonly { readonly phaseId: string; readonly itemId: string; readonly completed: boolean }[] {
  if (task.archived_at || !task.phase_id) return [];
  const phase = phases.find((p) => p.id === task.phase_id);
  if (!phase) return [];
  const key = normalizeWorkTitle(task.title);
  const targetDone = task.status === "done";
  const updates = phase.checklist
    .filter((item) => normalizeWorkTitle(item.title) === key && item.completed !== targetDone)
    .map((item) => ({ phaseId: phase.id, itemId: item.id, completed: targetDone }));
  if (updates.length) {
    logger.info("syncing checklist items from task", { taskId: task.id, count: updates.length, completed: targetDone });
  }
  return updates;
}

/**
 * Find active tasks in a phase that should be synced when a phase checklist item is toggled.
 * @param tasks All workspace tasks.
 * @param phaseId Target phase ID.
 * @param itemTitle Toggled checklist item title.
 * @param nextCompleted New checklist completion boolean.
 * @returns Matching active Task records whose status should change.
 */
export function findTasksToSyncFromChecklist(
  tasks: readonly Task[],
  phaseId: string,
  itemTitle: string,
  nextCompleted: boolean,
): readonly Task[] {
  const key = normalizeWorkTitle(itemTitle);
  if (!key) return [];
  const matched = tasks.filter((t) => {
    if (t.archived_at || t.phase_id !== phaseId) return false;
    if (normalizeWorkTitle(t.title) !== key) return false;
    return nextCompleted ? t.status !== "done" : t.status === "done";
  });
  if (matched.length) {
    logger.info("syncing tasks from phase checklist", { phaseId, count: matched.length, nextCompleted });
  }
  return matched;
}

export interface WorkReconcilePlan {
  readonly meetingPatches: readonly {
    readonly meetingId: string;
    readonly meetingTitle: string;
    readonly linkedItems: readonly { readonly actionItemId: string; readonly title: string; readonly taskId: string; readonly taskTitle: string }[];
    readonly nextActionItems: readonly MeetingActionItem[];
  }[];
  readonly discussionPatches: readonly {
    readonly discussionId: string;
    readonly discussionTitle: string;
    readonly addedTaskIds: readonly string[];
    readonly nextConvertedTaskIds: readonly string[];
  }[];
  readonly checklistPatches: readonly {
    readonly phaseId: string;
    readonly itemId: string;
    readonly itemTitle: string;
    readonly taskId: string;
    readonly nextCompleted: boolean;
  }[];
}

/**
 * Compute all missing cross-entity linkages across tasks, phase checklists, meeting action items, and discussions.
 * @param input Snapshot of active tasks, phases, meeting notes, and discussions.
 * @returns Reconcile plan listing every missing link or completion sync to apply.
 */
export function computeWorkReconcilePlan(input: {
  readonly tasks: readonly Task[];
  readonly phases: readonly Phase[];
  readonly meeting_notes: readonly MeetingNote[];
  readonly discussions: readonly Discussion[];
}): WorkReconcilePlan {
  const activeTasks = input.tasks.filter((t) => !t.archived_at);

  const meetingPatches: WorkReconcilePlan["meetingPatches"][number][] = [];
  for (const note of input.meeting_notes) {
    const linkedItems: { actionItemId: string; title: string; taskId: string; taskTitle: string }[] = [];
    const nextActionItems = note.action_items.map((item) => {
      const matched = resolveMeetingActionTask(item, activeTasks);
      if (!matched) return item;
      const needsLink = item.converted_task_id !== matched.id;
      const needsDueSync = (item.due_date ?? null) !== (matched.due_date ?? null);
      if (!needsLink && !needsDueSync) return item;
      linkedItems.push({ actionItemId: item.id, title: item.title, taskId: matched.id, taskTitle: matched.title });
      return { ...item, converted_task_id: matched.id, due_date: matched.due_date };
    });
    if (linkedItems.length > 0) {
      meetingPatches.push({ meetingId: note.id, meetingTitle: note.title, linkedItems, nextActionItems });
    }
  }

  const discussionPatches: WorkReconcilePlan["discussionPatches"][number][] = [];
  for (const disc of input.discussions) {
    const existingSet = new Set(disc.converted_task_ids);
    const addedTaskIds: string[] = [];
    for (const itemText of disc.items) {
      const matched = findMatchingTask(activeTasks, itemText, disc.phase_id ?? undefined)
        ?? findMatchingTask(activeTasks, itemText);
      if (matched && !existingSet.has(matched.id)) {
        existingSet.add(matched.id);
        addedTaskIds.push(matched.id);
      }
    }
    if (addedTaskIds.length > 0) {
      discussionPatches.push({
        discussionId: disc.id,
        discussionTitle: disc.title,
        addedTaskIds,
        nextConvertedTaskIds: [...existingSet],
      });
    }
  }

  const checklistPatches: WorkReconcilePlan["checklistPatches"][number][] = [];
  for (const phase of input.phases) {
    for (const item of phase.checklist) {
      const matched = findMatchingTask(activeTasks, item.title, phase.id);
      if (!matched) continue;
      const targetDone = matched.status === "done";
      if (item.completed !== targetDone) {
        checklistPatches.push({
          phaseId: phase.id,
          itemId: item.id,
          itemTitle: item.title,
          taskId: matched.id,
          nextCompleted: targetDone,
        });
      }
    }
  }

  return { meetingPatches, discussionPatches, checklistPatches };
}
