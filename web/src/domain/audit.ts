/**
 * @file Append-only Audit Log helpers: entry builder, Before->After diff computation, filtering, and exports.
 */
import type { AuditLogEntry } from "./types.ts";

export interface DiffPair {
  readonly field: string;
  readonly before: unknown;
  readonly after: unknown;
}

export interface AuditFilterOptions {
  readonly actorEmail?: string;
  readonly module?: string;
  readonly action?: string;
  readonly query?: string;
  readonly fromDate?: string;
  readonly toDate?: string;
}

export interface CreateAuditParams {
  readonly actor_email: string;
  readonly actor_name: string;
  readonly module: string;
  readonly action: string;
  readonly target_id: string;
  readonly target_title: string;
  readonly before_data: Record<string, unknown> | null;
  readonly after_data: Record<string, unknown> | null;
  readonly summary: string;
}

/**
 * Create an immutable AuditLogEntry record with UUID and current ISO timestamp.
 * @param params Audit payload fields.
 * @returns Frozen AuditLogEntry object.
 */
export function createAuditEntry(params: CreateAuditParams): AuditLogEntry {
  const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `audit-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  return Object.freeze({
    id,
    created_at: new Date().toISOString(),
    ...params,
  });
}

/**
 * Compute field-level Before -> After diff pairs between two JSON snapshots.
 * @param before Snapshot before mutation (or null for create).
 * @param after Snapshot after mutation (or null for delete).
 * @returns List of changed fields with before and after values.
 */
export function computeDiffPairs(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): DiffPair[] {
  const keys = new Set([
    ...Object.keys(before ?? {}),
    ...Object.keys(after ?? {}),
  ]);
  const diffs: DiffPair[] = [];
  for (const field of keys) {
    const bVal = before ? before[field] : undefined;
    const aVal = after ? after[field] : undefined;
    if (JSON.stringify(bVal) !== JSON.stringify(aVal)) {
      diffs.push({ field, before: bVal ?? null, after: aVal ?? null });
    }
  }
  return diffs;
}

/**
 * Filter audit logs by actor, module, action, date range, and free-text query.
 * @param logs Full list of audit entries.
 * @param filters Active filter criteria.
 * @returns Filtered list ordered newest-first.
 */
export function filterAuditLogs(
  logs: readonly AuditLogEntry[],
  filters: AuditFilterOptions,
): AuditLogEntry[] {
  const q = (filters.query || "").trim().toLowerCase();
  return logs.filter((entry) => {
    if (filters.actorEmail && entry.actor_email !== filters.actorEmail) return false;
    if (filters.module && entry.module !== filters.module) return false;
    if (filters.action && entry.action !== filters.action) return false;
    const day = entry.created_at.slice(0, 10);
    if (filters.fromDate && day < filters.fromDate) return false;
    if (filters.toDate && day > filters.toDate) return false;
    if (!q) return true;
    const haystack = `${entry.actor_name} ${entry.module} ${entry.action} ${entry.target_title} ${entry.summary}`.toLowerCase();
    return haystack.includes(q);
  });
}

/**
 * Escape one CSV cell value safely.
 * @param raw Raw cell value.
 * @returns Quoted CSV string.
 */
function csvCell(raw: unknown): string {
  const text = String(raw ?? "").replaceAll('"', '""');
  return `"${text}"`;
}

/**
 * Export filtered audit logs as RFC-4180 CSV text.
 * @param logs Audit entries to export.
 * @returns CSV string with UTF-8 header row.
 */
export function exportAuditCsv(logs: readonly AuditLogEntry[]): string {
  const header = ["id", "created_at", "actor_email", "actor_name", "module", "action", "target_title", "summary"].join(",");
  const rows = logs.map((l) =>
    [l.id, l.created_at, l.actor_email, l.actor_name, l.module, l.action, l.target_title, l.summary]
      .map(csvCell)
      .join(","),
  );
  return [header, ...rows].join("\n");
}

/**
 * Export filtered audit logs as pretty-printed JSON.
 * @param logs Audit entries to export.
 * @returns Formatted JSON string.
 */
export function exportAuditJson(logs: readonly AuditLogEntry[]): string {
  return JSON.stringify(logs, null, 2);
}

/**
 * Escape Markdown table cell delimiters and newlines.
 * @param value Raw cell text.
 * @returns Escaped single-line string.
 */
function escapeMdCell(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ");
}

/**
 * Export filtered audit logs as a Markdown audit table.
 * @param logs Audit entries to export.
 * @returns Markdown document string.
 */
export function exportAuditMarkdown(logs: readonly AuditLogEntry[]): string {
  const lines = [
    "# 操作稽核日誌匯出（Audit Log）",
    "",
    "| 時間 | 操作者 | 模組 | 動作 | 目標 | 摘要 |",
    "|---|---|---|---|---|---|",
  ];
  for (const l of logs) {
    lines.push(
      `| ${l.created_at} | ${escapeMdCell(l.actor_name)} | ${escapeMdCell(l.module)} | ${escapeMdCell(l.action)} | ${escapeMdCell(l.target_title)} | ${escapeMdCell(l.summary)} |`,
    );
  }
  return lines.join("\n");
}
