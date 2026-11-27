/**
 * @file Per-phase discussion thread initializer and bidirectional resolution summary helpers.
 */
import type { Discussion, Phase } from "./types.ts";

export interface PhaseDiscussionSummary {
  readonly threads: readonly Discussion[];
  readonly primary: Discussion | null;
  readonly openCount: number;
  readonly resolvedCount: number;
  readonly totalReplies: number;
  readonly label: string;
  readonly tone: "good" | "warn" | "";
}

/**
 * Ensure every project phase has at least one linked discussion thread without overwriting existing threads.
 * @param phases Ordered project phases.
 * @param existing Existing discussion threads from seed, storage, or backup.
 * @returns Combined Discussion array with default per-phase threads appended for uncovered phases.
 */
export function buildDefaultPhaseDiscussions(
  phases: readonly Phase[],
  existing: readonly Discussion[],
): Discussion[] {
  const result = [...existing];
  for (const phase of phases) {
    if (result.some((d) => d.phase_id === phase.id)) continue;
    const allDone = phase.checklist.length > 0 && phase.checklist.every((c) => c.completed);
    result.push({
      id: `disc-${phase.id}`,
      title: `${phase.title} — 階段討論串`,
      author_email: "s001@example.edu",
      status: allDone ? "resolved" : "open",
      items: phase.deliverables.length ? [...phase.deliverables] : [`討論「${phase.title}」執行與待確認項目`],
      replies: [],
      converted_task_ids: [],
      created_at: `${phase.start_date}T09:00:00Z`,
      phase_id: phase.id,
      resolved_by: allDone ? "團隊共識" : null,
      resolved_at: allDone ? `${phase.end_date}T18:00:00Z` : null,
    });
  }
  return result;
}

/**
 * Summarize discussion resolution status and reply counts for one project phase.
 * @param phaseId Target phase ID.
 * @param discussions Complete discussions array.
 * @returns Aggregated PhaseDiscussionSummary for Gantt, Overview, and reports.
 */
export function summarizePhaseDiscussions(
  phaseId: string,
  discussions: readonly Discussion[],
): PhaseDiscussionSummary {
  const threads = discussions.filter((d) => d.phase_id === phaseId);
  const openCount = threads.filter((d) => d.status === "open").length;
  const resolvedCount = threads.filter((d) => d.status === "resolved").length;
  const totalReplies = threads.reduce((acc, d) => acc + d.replies.length, 0);
  const primary = threads.find((d) => d.status === "open") ?? threads[0] ?? null;

  if (!threads.length) {
    return { threads, primary, openCount, resolvedCount, totalReplies, label: "尚未開啟討論", tone: "" };
  }
  if (openCount > 0) {
    return { threads, primary, openCount, resolvedCount, totalReplies, label: "討論待解決", tone: "warn" };
  }
  return { threads, primary, openCount, resolvedCount, totalReplies, label: "討論已解決", tone: "good" };
}
