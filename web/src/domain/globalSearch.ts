/**
 * @file Unified global full-text search across tasks, phases, discussions, meetings, announcements, and resources.
 */
import { filterActiveDataset } from "./archive.ts";
import type { HubDataset } from "./types.ts";
import type { NotificationTargetView } from "./notifications.ts";

export interface GlobalSearchResult {
  readonly id: string;
  readonly entity: "task" | "phase" | "discussion" | "meeting" | "announcement" | "resource";
  readonly badge: string;
  readonly title: string;
  readonly subtitle: string;
  readonly targetView: NotificationTargetView;
  readonly targetId: string;
  readonly subTab?: string;
}

/**
 * Match a case-insensitive query string against concatenated text parts.
 * @param needle Lowercase trimmed query string.
 * @param parts Text fields to inspect.
 * @returns True when query appears in combined text.
 */
function matchesQuery(needle: string, ...parts: Array<string | undefined | null>): boolean {
  return parts.filter(Boolean).join(" ").toLowerCase().includes(needle);
}

/**
 * Search active workspace items across all 6 collaborative modules for Command Palette jump.
 * @param dataset Complete HubDataset (archived items are excluded automatically).
 * @param query User search query text.
 * @returns Up to 24 matching GlobalSearchResult entries.
 */
export function searchHubDataset(dataset: HubDataset, query: string): GlobalSearchResult[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const ds = filterActiveDataset(dataset);
  const results: GlobalSearchResult[] = [];
  for (const t of ds.tasks) {
    if (matchesQuery(needle, t.title, t.description, t.tags.join(" "))) {
      results.push({ id: `task-${t.id}`, entity: "task", badge: "任務", title: t.title, subtitle: t.description || t.status, targetView: "tasks", targetId: t.id });
    }
  }
  for (const ph of ds.phases) {
    if (matchesQuery(needle, ph.title, ph.deliverables.join(" "), ph.checklist.map((c) => c.title).join(" "))) {
      results.push({ id: `phase-${ph.id}`, entity: "phase", badge: "階段", title: ph.title, subtitle: `${ph.start_date} ~ ${ph.end_date}`, targetView: "schedule", targetId: ph.id });
    }
  }
  for (const d of ds.discussions) {
    if (matchesQuery(needle, d.title, d.items.join(" "), d.replies.map((r) => r.body).join(" "))) {
      results.push({ id: `disc-${d.id}`, entity: "discussion", badge: "討論", title: d.title, subtitle: d.status === "resolved" ? "已解決" : "待解決", targetView: "meetings", targetId: d.id, subTab: "discussions" });
    }
  }
  for (const m of ds.meeting_notes) {
    if (matchesQuery(needle, m.title, m.summary, m.advisor_feedback)) {
      results.push({ id: `meet-${m.id}`, entity: "meeting", badge: "會議", title: m.title, subtitle: m.meeting_date, targetView: "meetings", targetId: m.id, subTab: "notes" });
    }
  }
  for (const a of ds.announcements) {
    if (matchesQuery(needle, a.title, a.body, a.category)) {
      results.push({ id: `ann-${a.id}`, entity: "announcement", badge: "公告", title: a.title, subtitle: a.category, targetView: "meetings", targetId: a.id, subTab: "announcements" });
    }
  }
  for (const r of ds.resources) {
    if (matchesQuery(needle, r.title, r.description, r.url)) {
      results.push({ id: `res-${r.id}`, entity: "resource", badge: "資源", title: r.title, subtitle: r.category, targetView: "resources", targetId: r.id });
    }
  }
  return results.slice(0, 24);
}
