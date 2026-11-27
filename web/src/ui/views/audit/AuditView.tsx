/**
 * @file Immutable Audit Log view with multi-filters, expandable Before->After Diff, and CSV/JSON/MD exports.
 */
import { useState } from "react";
import {
  computeDiffPairs,
  exportAuditCsv,
  exportAuditJson,
  exportAuditMarkdown,
  filterAuditLogs,
} from "../../../domain/audit.ts";
import { hasPermission } from "../../../domain/permissions.ts";
import type { HubDataset, MemberProfile } from "../../../domain/types.ts";
import { Icon } from "../../components/Icons.tsx";
import { EmptyState } from "../../components/UiStates.tsx";

/**
 * Trigger browser download for exported Audit Log content.
 * @param filename Target file name.
 * @param content File body text.
 * @param mime MIME type.
 */
function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * Render the append-only Audit Log viewer (zero edit/delete buttons by design).
 * @param props Complete dataset and active user profile.
 * @returns Audit section JSX.
 */
export function AuditView(props: {
  readonly dataset: HubDataset;
  readonly user: MemberProfile;
}) {
  const [actorEmail, setActorEmail] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState(props.dataset.audit_logs[0]?.id ?? "");

  const filtered = filterAuditLogs(props.dataset.audit_logs, {
    actorEmail: actorEmail || undefined,
    module: moduleFilter || undefined,
    query: query || undefined,
  });
  const modules = Array.from(new Set(props.dataset.audit_logs.map((l) => l.module)));
  const canExport = hasPermission(props.user, "audit.export");

  return (
    <section className="view-enter">
      <div className="card stack">
        <div className="card-head">
          <div>
            <div className="eyebrow">Append-Only · 資料庫 RLS 鎖定全面禁止 UPDATE / DELETE</div>
            <div className="h2">全操作稽核日誌（Audit Log · 共 {filtered.length} 筆）</div>
          </div>
          {canExport ? (
            <div className="row">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => triggerDownload("audit_logs.csv", exportAuditCsv(filtered), "text/csv;charset=utf-8")}>
                <Icon name="download" />
                匯出 CSV
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => triggerDownload("audit_logs.json", exportAuditJson(filtered), "application/json")}>
                匯出 JSON
              </button>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => triggerDownload("audit_logs.md", exportAuditMarkdown(filtered), "text/markdown;charset=utf-8")}>
                匯出 Markdown
              </button>
            </div>
          ) : null}
        </div>

        <div className="row" style={{ gap: 10 }}>
          <select className="select" style={{ maxWidth: 180 }} aria-label="篩選操作者" value={actorEmail} onChange={(e) => setActorEmail(e.target.value)}>
            <option value="">全部組員</option>
            {props.dataset.member_profiles.map((m) => (
              <option key={m.email} value={m.email}>{m.display_name}</option>
            ))}
          </select>
          <select className="select" style={{ maxWidth: 160 }} aria-label="篩選模組" value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}>
            <option value="">全部模組</option>
            {modules.map((mod) => <option key={mod} value={mod}>{mod}</option>)}
          </select>
          <input
            className="input"
            style={{ maxWidth: 260 }}
            placeholder="搜尋目標名稱或摘要..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {!filtered.length ? (
          <EmptyState title="查無符合條件的操作紀錄" description="嘗試調整操作者或模組篩選條件。" />
        ) : (
          <div className="stack" style={{ gap: 10 }}>
            {filtered.map((entry) => {
              const isOpen = expandedId === entry.id;
              const diffs = computeDiffPairs(entry.before_data, entry.after_data);
              return (
                <div
                  key={entry.id}
                  className="subcard stack"
                  style={{ gap: 8, cursor: "pointer" }}
                  onClick={() => setExpandedId(isOpen ? "" : entry.id)}
                >
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <div>
                      <span className="mono muted small">{entry.created_at.slice(5, 16).replace("T", " ")}</span>
                      {" · "}
                      <strong>{entry.actor_name}</strong>
                      {" · "}
                      <span className="pill-tag good">{entry.module}.{entry.action}</span>
                      {" · "}
                      <span>{entry.summary}</span>
                    </div>
                    <span className="small muted">{isOpen ? "收合 Diff" : "展開 Diff"}</span>
                  </div>

                  {isOpen ? (
                    <div className="card stack" style={{ padding: 12, borderRadius: 10, gap: 6 }}>
                      <div className="mono small muted">Target: {entry.target_title} ({entry.target_id})</div>
                      {diffs.length ? diffs.map((d) => (
                        <div key={d.field} className="grid-2 mono" style={{ fontSize: 12, gap: 8 }}>
                          <div style={{ color: "var(--danger)" }}>- {d.field}: {JSON.stringify(d.before)}</div>
                          <div style={{ color: "var(--accent)" }}>+ {d.field}: {JSON.stringify(d.after)}</div>
                        </div>
                      )) : <div className="mono small muted">無前後欄位差異（純事件記錄）</div>}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
