/**
 * @file Pure Live Mode realtime helpers: merge a Supabase `postgres_changes` row payload straight into the
 * HubDataset (no refetch), and pick only the collections a refetch changed so concurrent patches never clobber each other.
 */
import { createLogger } from "../config/logger.ts";
import type { HubDataset } from "../domain/types.ts";

const logger = createLogger("adapters/realtimeMerge");

/** Tables subscribed through Supabase Realtime `postgres_changes` (must match migration 012). */
export const REALTIME_TABLES = [
  "tasks", "task_comments", "discussions", "announcements", "phases", "phase_checklists",
  "schedule_events", "meeting_notes", "resources", "resource_annotations", "audit_logs",
] as const;

/** One Supabase Realtime row change. `old` only carries the primary key unless REPLICA IDENTITY FULL. */
export interface RealtimeChange {
  readonly table: string;
  readonly eventType: "INSERT" | "UPDATE" | "DELETE";
  readonly new: Record<string, unknown>;
  readonly old: Record<string, unknown>;
}

type Row = Record<string, unknown>;
type Comparator = (a: Row, b: Row) => number;

/**
 * Build a comparator on a string column.
 * @param key Column name.
 * @param dir 1 ascending, -1 descending.
 * @returns Comparator.
 */
function byText(key: string, dir: 1 | -1): Comparator {
  return (a, b) => dir * String(a[key] ?? "").localeCompare(String(b[key] ?? ""));
}

/** Row-mergeable collections with the same ordering the initial SELECT uses (supabaseLoader.queryAllTables). */
const MERGEABLE: Readonly<Record<string, { readonly sort: Comparator; readonly limit?: number }>> = {
  tasks: { sort: byText("created_at", -1) },
  task_comments: { sort: byText("created_at", 1) },
  discussions: { sort: byText("created_at", -1) },
  announcements: { sort: byText("created_at", -1) },
  schedule_events: { sort: byText("start_at", 1) },
  meeting_notes: { sort: byText("meeting_date", -1) },
  resources: { sort: byText("updated_at", -1) },
  resource_annotations: { sort: (a, b) => Number(a.page_number ?? 0) - Number(b.page_number ?? 0) || byText("created_at", 1)(a, b) },
  audit_logs: { sort: byText("created_at", -1), limit: 200 },
};

/**
 * Upsert or remove one row in a sorted collection.
 * @param rows Current rows.
 * @param change Realtime change.
 * @param spec Sort order and optional size cap.
 * @returns New rows array.
 */
function mergeRows(rows: readonly Row[], change: RealtimeChange, spec: { readonly sort: Comparator; readonly limit?: number }): Row[] {
  const id = (change.eventType === "DELETE" ? change.old.id : change.new.id) as string | undefined;
  const others = rows.filter((r) => r.id !== id);
  if (change.eventType === "DELETE") return others;
  const merged = [...others, change.new].sort(spec.sort);
  return spec.limit ? merged.slice(0, spec.limit) : merged;
}

/**
 * Tell whether a change can be merged row-by-row (known flat table and a primary key present).
 * @param change Realtime change payload.
 * @returns True when applyRealtimeChange will merge it; false means refetch the table.
 */
export function canMergeRealtimeChange(change: RealtimeChange): boolean {
  const id = change.eventType === "DELETE" ? change.old.id : change.new.id;
  return Boolean(MERGEABLE[change.table]) && Boolean(id);
}

/**
 * Apply a Realtime row change to the dataset without refetching.
 * @param current Current HubDataset.
 * @param change Realtime change payload.
 * @returns Updated dataset, or null when the table cannot be merged row-by-row (caller should refetch it).
 */
export function applyRealtimeChange(current: HubDataset, change: RealtimeChange): HubDataset | null {
  const spec = MERGEABLE[change.table];
  if (!spec) return null;
  const id = change.eventType === "DELETE" ? change.old.id : change.new.id;
  if (!id) {
    logger.warn("realtime change without primary key; refetching", { table: change.table });
    return null;
  }
  const rows = (current as unknown as Record<string, readonly Row[]>)[change.table] ?? [];
  return { ...current, [change.table]: mergeRows(rows, change, spec) } as HubDataset;
}

/**
 * Return only the top-level collections that differ between a snapshot and a refetch based on it.
 * Spread the result over the latest state so a concurrent refresh of another table is kept.
 * @param before Snapshot the refetch started from.
 * @param after Refetch result.
 * @returns Partial dataset with changed keys only.
 */
export function pickChangedCollections(before: HubDataset, after: HubDataset): Partial<HubDataset> {
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(after) as Array<keyof HubDataset>) {
    if (after[key] !== before[key]) patch[key] = after[key];
  }
  return patch as Partial<HubDataset>;
}
