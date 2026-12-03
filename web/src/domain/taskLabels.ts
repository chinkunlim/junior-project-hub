/**
 * @file Display labels for task enums, so the Chinese UI never shows raw values such as "high" / "medium".
 */
import type { Task, TaskPriority } from "./types.ts";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Chinese label for each task priority (Kanban, table and inspector share it). */
export const PRIORITY_LABEL: Readonly<Record<TaskPriority, string>> = Object.freeze({
  high: "高優先",
  medium: "中優先",
  low: "低優先",
});

/**
 * Build an optimistic-locked due_date update patch from a raw `<input type="date">` value.
 * Returns null when the input is incomplete/invalid or matches the task's current due_date.
 * @param task Target task record.
 * @param rawDate Raw date string (`YYYY-MM-DD` or `""` to clear).
 * @returns Partial Task patch with `expected_updated_at`, or null if no update should be sent.
 */
export function buildTaskDueDatePatch(task: Task, rawDate: string): Partial<Task> | null {
  const trimmed = rawDate.trim();
  if (trimmed !== "" && !ISO_DATE_RE.test(trimmed)) return null;
  const nextDue = trimmed === "" ? null : trimmed;
  if ((task.due_date ?? null) === nextDue) return null;
  return { due_date: nextDue, expected_updated_at: task.updated_at };
}
