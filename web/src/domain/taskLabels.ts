/**
 * @file Display labels for task enums, so the Chinese UI never shows raw values such as "high" / "medium".
 */
import type { TaskPriority } from "./types.ts";

/** Chinese label for each task priority (Kanban, table and inspector share it). */
export const PRIORITY_LABEL: Readonly<Record<TaskPriority, string>> = Object.freeze({
  high: "高優先",
  medium: "中優先",
  low: "低優先",
});
