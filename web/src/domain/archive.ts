/**
 * @file Pure soft-delete filtering helpers so archived records stay in storage/DB while remaining hidden from UI.
 */
import type { HubDataset } from "./types.ts";

/**
 * Determine whether a soft-deletable record is active (not archived).
 * @param item Record that may carry `archived_at`.
 * @returns True when record has not been archived.
 */
export function isActiveRecord(item: { readonly archived_at?: string | null }): boolean {
  return !item.archived_at;
}

/**
 * Return a view-safe HubDataset excluding archived tasks, announcements, and resources.
 * @param dataset Complete HubDataset including archived database rows.
 * @returns Filtered HubDataset for UI views and analytics.
 */
export function filterActiveDataset(dataset: HubDataset): HubDataset {
  return {
    ...dataset,
    tasks: dataset.tasks.filter(isActiveRecord),
    announcements: dataset.announcements.filter(isActiveRecord),
    resources: dataset.resources.filter(isActiveRecord),
  };
}

export interface ArchivedItemSummary {
  readonly entity: "tasks" | "announcements" | "resources";
  readonly entityLabel: string;
  readonly id: string;
  readonly title: string;
  readonly archived_at: string;
  readonly archived_by: string;
}

/**
 * Collect all archived (soft-deleted) records across tasks, announcements, and resources for Admin restoration.
 * @param dataset Complete HubDataset containing both active and archived records.
 * @returns Archived items sorted by newest `archived_at` first.
 */
export function collectArchivedItems(dataset: HubDataset): ArchivedItemSummary[] {
  const mapList = (
    entity: ArchivedItemSummary["entity"],
    entityLabel: string,
    rows: readonly { readonly id: string; readonly title: string; readonly archived_at?: string | null; readonly archived_by?: string | null }[],
  ): ArchivedItemSummary[] => rows.filter((r) => Boolean(r.archived_at)).map((r) => ({
    entity, entityLabel, id: r.id, title: r.title, archived_at: String(r.archived_at), archived_by: String(r.archived_by || ""),
  }));
  return [
    ...mapList("tasks", "任務", dataset.tasks),
    ...mapList("announcements", "公告", dataset.announcements),
    ...mapList("resources", "資源", dataset.resources),
  ].sort((a, b) => b.archived_at.localeCompare(a.archived_at));
}
