/**
 * @file Full Project Span Gantt chart with expandable phase checklists and completed_by/at auto-stamping.
 */
import { useState } from "react";
import { computePhaseBar, computeProjectSpanMetrics } from "../../../domain/calendar.ts";
import type { Phase, ProjectSettings } from "../../../domain/types.ts";

/**
 * Render one expandable Gantt phase bar with checklist items and blocked toggle.
 * @param props Phase record, project settings, expanded state, and mutation callbacks.
 * @returns Phase Gantt card JSX.
 */
function PhaseGanttRow(props: {
  readonly phase: Phase;
  readonly settings: ProjectSettings;
  readonly expanded: boolean;
  readonly onToggleExpand: () => void;
  readonly onToggleChecklist: (itemId: string) => void;
  readonly onToggleBlocked: (blocked: boolean, reason: string) => void;
}) {
  const bar = computePhaseBar(
    props.phase,
    props.settings.project_start_date,
    props.settings.project_end_date,
  );
  const [reason, setReason] = useState(props.phase.blocked_reason);

  return (
    <div className="subcard stack" style={{ gap: 10 }}>
      <div className="row" style={{ justifyContent: "space-between", cursor: "pointer" }} onClick={props.onToggleExpand}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14 }}>{props.phase.title}</div>
          <div className="small mono muted">
            {props.phase.start_date} ~ {props.phase.end_date} · 細項 {bar.doneCount}/{bar.totalCount} ({bar.completionPct}%)
          </div>
        </div>
        <div className="row">
          {props.phase.blocked ? <span className="pill-tag danger">卡關中</span> : null}
          <span className={`pill-tag ${bar.completionPct === 100 ? "good" : ""}`}>{props.expanded ? "收合細項" : "展開細項"}</span>
        </div>
      </div>

      <div className="gantt-track" title={`時間位置 ${bar.leftPct}% ~ ${(bar.leftPct + bar.widthPct).toFixed(1)}%`}>
        <div
          className="gantt-fill"
          style={{
            left: `${bar.leftPct}%`,
            width: `${bar.widthPct}%`,
            opacity: bar.completionPct === 100 ? 1 : 0.78,
          }}
        />
      </div>

      {props.expanded ? (
        <div className="stack" style={{ gap: 8, paddingTop: 6, borderTop: "1px solid var(--line)" }}>
          {props.phase.checklist.map((item) => (
            <label key={item.id} className="row" style={{ justifyContent: "space-between", fontSize: 13 }}>
              <span className="row" style={{ gap: 8, flex: 1 }}>
                <input
                  type="checkbox"
                  checked={item.completed}
                  onChange={() => props.onToggleChecklist(item.id)}
                />
                <span style={{ textDecoration: item.completed ? "line-through" : undefined }}>{item.title}</span>
              </span>
              <span className="mono muted" style={{ fontSize: 11.5 }}>
                {item.completed && item.completed_by ? `由 ${item.completed_by} 完成 (${item.completed_at})` : "未完成"}
              </span>
            </label>
          ))}

          <div className="row" style={{ gap: 8, paddingTop: 6 }}>
            <input
              className="input"
              style={{ maxWidth: 320 }}
              placeholder="若有卡關請輸入原因說明..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <button
              type="button"
              className={`btn btn-sm ${props.phase.blocked ? "btn-soft" : "btn-danger"}`}
              onClick={() => props.onToggleBlocked(!props.phase.blocked, reason)}
            >
              {props.phase.blocked ? "解除卡關標記" : "標記階段卡關"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Render the Project Span (Start -> End) Gantt timeline with today marker.
 * @param props Phases, project settings, today date, and checklist/blocked handlers.
 * @returns Full Project Span Gantt JSX.
 */
export function ScheduleGanttPanel(props: {
  readonly phases: readonly Phase[];
  readonly settings: ProjectSettings;
  readonly todayDate: string;
  readonly onToggleChecklist: (phaseId: string, itemId: string) => void;
  readonly onToggleBlocked: (phaseId: string, blocked: boolean, reason: string) => void;
}) {
  const [expandedId, setExpandedId] = useState<string>(props.phases[1]?.id ?? props.phases[0]?.id ?? "");
  const span = computeProjectSpanMetrics(
    props.settings.project_start_date,
    props.settings.project_end_date,
    props.todayDate,
  );

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="eyebrow">專案全期時間軸（依資料庫 project_start_date → project_end_date）</div>
          <div className="h2">
            {props.settings.project_start_date} 開案 → {props.settings.project_end_date} 結案（共 {span.totalWeeks} 週）
          </div>
        </div>
        <span className="pill-tag good mono">今日進度：第 {span.currentWeek} 週 ({span.progressPct}%)</span>
      </div>

      <div className="subcard stack" style={{ gap: 8, position: "relative" }}>
        <div className="small muted">全期時間進度條（紅線標示今日 {props.todayDate}）</div>
        <div className="gantt-track" style={{ overflow: "visible" }}>
          <div className="gantt-fill" style={{ left: 0, width: `${span.progressPct}%`, background: "var(--accent-soft)" }} />
          <div className="gantt-today-line" style={{ left: `${span.progressPct}%` }} title={`今日 ${props.todayDate}`} />
        </div>
      </div>

      {props.phases.map((phase) => (
        <PhaseGanttRow
          key={phase.id}
          phase={phase}
          settings={props.settings}
          expanded={expandedId === phase.id}
          onToggleExpand={() => setExpandedId(expandedId === phase.id ? "" : phase.id)}
          onToggleChecklist={(itemId) => props.onToggleChecklist(phase.id, itemId)}
          onToggleBlocked={(blocked, reason) => props.onToggleBlocked(phase.id, blocked, reason)}
        />
      ))}
    </div>
  );
}
