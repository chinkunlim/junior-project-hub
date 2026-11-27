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
