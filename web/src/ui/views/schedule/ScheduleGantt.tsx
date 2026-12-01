/**
 * @file Full Project Span Gantt chart with expandable phase checklists and completed_by/at auto-stamping.
 * Supports early pre-work start on future phases.
 */
import { useEffect, useState } from "react";
import { computePhaseBar, computeProjectSpanMetrics } from "../../../domain/calendar.ts";
import { summarizePhaseDiscussions, type PhaseDiscussionSummary } from "../../../domain/phaseDiscussions.ts";
import { resolvePhaseExecutionState, type PhaseExecutionState } from "../../../domain/phaseState.ts";
import type { PresenceMember } from "../../../domain/presence.ts";
import type { Discussion, Phase, ProjectSettings, Task } from "../../../domain/types.ts";
import { moveIdAt, PhaseExpandedBody } from "./PhaseExpandedBody.tsx";

/**
 * Render status pill and early-start CTA buttons inside a Gantt phase header.
 * @param props Execution state, permissions, expanded flag, and early-start action handler.
 * @returns Header action tags JSX.
 */
function PhaseRowHeaderActions(props: {
  readonly state: PhaseExecutionState;
  readonly discSummary: PhaseDiscussionSummary;
  readonly canStartEarly: boolean;
  readonly expanded: boolean;
  readonly onStartEarly: () => void;
}) {
  return (
    <div className="row" style={{ gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
      <span className={`pill-tag ${props.state.pillTone}`}>{props.state.label}</span>
      <span className="small muted mono">
        {props.discSummary.label}{props.discSummary.totalReplies ? ` (${props.discSummary.totalReplies})` : ""}
      </span>
      {props.state.canStartEarly && props.canStartEarly ? (
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={(e) => {
            e.stopPropagation();
            props.onStartEarly();
          }}
        >
          開始執行（前置作業）
        </button>
      ) : null}
      <span className="small muted">
        {props.expanded ? "收合細項" : "展開細項"}
      </span>
    </div>
  );
}

/**
 * Render one expandable Gantt phase bar with checklist items and blocked toggle.
 * @param props Phase record, project settings, expanded state, and mutation callbacks.
 * @returns Phase Gantt card JSX.
 */
/**
 * Resolve semantic status color for a Gantt phase bar or timeline node.
 * @param state Resolved phase execution state.
 * @param completionPct Phase checklist completion percentage (0..100).
 * @returns Hex color string for status encoding.
 */
function resolvePhaseColor(state: PhaseExecutionState, completionPct: number): string {
  if (state.code === "blocked") return "#C53030";
  if (completionPct === 100 || state.code === "completed") return "#2F855A";
  if (state.code === "in_progress" || state.code === "early_started") return "#2B6CB0";
  return "#94A3B8";
}

function PhaseGanttRow(props: {
  readonly phase: Phase;
  readonly userEmail: string;
  readonly onlinePeers: readonly PresenceMember[];
  readonly linkedTasks: readonly Task[];
  readonly discussions: readonly Discussion[];
  readonly settings: ProjectSettings;
  readonly todayDate: string;
  readonly focusPhaseId?: string;
  readonly canStartEarly: boolean;
  readonly canManageDates: boolean;
  readonly canResolveDiscussion: boolean;
  readonly expanded: boolean;
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly onMovePhase: (delta: -1 | 1) => void;
  readonly onToggleExpand: () => void;
  readonly onToggleChecklist: (itemId: string) => void;
  readonly onAddChecklist: (title: string) => void;
  readonly onUpdateChecklist: (itemId: string, title: string) => void;
  readonly onDeleteChecklist: (itemId: string) => void;
  readonly onReorderChecklist: (orderedItemIds: readonly string[]) => void;
  readonly onToggleBlocked: (blocked: boolean, reason: string) => void;
  readonly onToggleEarlyStart: (started: boolean) => void;
  readonly onUpdateDates: (startDate: string, endDate: string) => void;
  readonly onUpdatePhaseDetails: (title: string, deliverables: readonly string[]) => void;
  readonly onOpenTask: (taskId: string) => void;
  readonly onCreateDiscussion: (title: string, items: readonly string[], phaseId?: string | null) => Promise<void>;
  readonly onAddDiscussionReply: (discussionId: string, body: string) => Promise<void>;
  readonly onToggleDiscussionStatus: (discussionId: string) => Promise<void>;
}) {
  const bar = computePhaseBar(props.phase, props.settings.project_start_date, props.settings.project_end_date);
  const state = resolvePhaseExecutionState(props.phase, props.todayDate);
  const discSummary = summarizePhaseDiscussions(props.phase.id, props.discussions);
  const statusColor = resolvePhaseColor(state, bar.completionPct);

  return (
    <div
      className="subcard stack timeline-node"
      style={{ gap: 10, borderLeft: `4px solid ${statusColor}`, ["--node-color" as string]: statusColor }}
    >
      <div className="row" style={{ justifyContent: "space-between", cursor: "pointer" }} onClick={props.onToggleExpand}>
        <div>
          <div className="row" style={{ gap: 8 }}>
            <span className="status-dot" style={{ background: statusColor }} />
            <span style={{ fontWeight: 700, fontSize: 14.5 }}>{props.phase.title}</span>
          </div>
          <div className="small mono muted" style={{ marginTop: 2 }}>
            {props.phase.start_date} ~ {props.phase.end_date} · 細項 {bar.doneCount}/{bar.totalCount} ({bar.completionPct}%)
          </div>
        </div>
        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          {props.canManageDates ? (
            <div className="row" style={{ gap: 2 }} onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={!props.canMoveUp}
                title="上移階段"
                onClick={() => props.onMovePhase(-1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={!props.canMoveDown}
                title="下移階段"
                onClick={() => props.onMovePhase(1)}
              >
                ↓
              </button>
            </div>
          ) : null}
          <PhaseRowHeaderActions
            state={state}
            discSummary={discSummary}
            canStartEarly={props.canStartEarly}
            expanded={props.expanded}
            onStartEarly={() => props.onToggleEarlyStart(true)}
          />
        </div>
      </div>

      <div className="gantt-track" title={`時間位置 ${bar.leftPct}% ~ ${(bar.leftPct + bar.widthPct).toFixed(1)}% · 完成度 ${bar.completionPct}%`}>
        <div
          className="gantt-fill"
          style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%`, background: statusColor, opacity: 0.24 }}
        />
        <div
          className="gantt-fill"
          style={{ left: `${bar.leftPct}%`, width: `${(bar.widthPct * Math.max(bar.completionPct, 4)) / 100}%`, background: statusColor }}
        />
      </div>

      {props.expanded ? (
        <PhaseExpandedBody
          phase={props.phase}
          userEmail={props.userEmail}
          onlinePeers={props.onlinePeers}
          linkedTasks={props.linkedTasks}
          discussions={props.discussions}
          state={state}
          canStartEarly={props.canStartEarly}
          canManageDates={props.canManageDates}
          canResolveDiscussion={props.canResolveDiscussion}
          onToggleChecklist={props.onToggleChecklist}
          onAddChecklist={props.onAddChecklist}
          onUpdateChecklist={props.onUpdateChecklist}
          onDeleteChecklist={props.onDeleteChecklist}
          onReorderChecklist={props.onReorderChecklist}
          onToggleBlocked={props.onToggleBlocked}
          onRevertEarly={() => props.onToggleEarlyStart(false)}
          onUpdateDates={props.onUpdateDates}
          onUpdatePhaseDetails={props.onUpdatePhaseDetails}
          onOpenTask={props.onOpenTask}
          onCreateDiscussion={props.onCreateDiscussion}
          onAddDiscussionReply={props.onAddDiscussionReply}
          onToggleDiscussionStatus={props.onToggleDiscussionStatus}
        />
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
  readonly tasks: readonly Task[];
  readonly discussions: readonly Discussion[];
  readonly settings: ProjectSettings;
  readonly todayDate: string;
  readonly userEmail: string;
  readonly onlinePeers: readonly PresenceMember[];
  readonly onFocusEditingTarget: (id: string | null, title: string | null) => void;
  readonly focusPhaseId?: string;
  readonly canStartEarly: boolean;
  readonly canManageDates: boolean;
  readonly canResolveDiscussion: boolean;
  readonly onToggleChecklist: (phaseId: string, itemId: string) => void;
  readonly onAddChecklist: (phaseId: string, title: string) => void;
  readonly onUpdateChecklist: (phaseId: string, itemId: string, title: string) => void;
  readonly onDeleteChecklist: (phaseId: string, itemId: string) => void;
  readonly onReorderChecklist: (phaseId: string, orderedItemIds: readonly string[]) => void;
  readonly onToggleBlocked: (phaseId: string, blocked: boolean, reason: string) => void;
  readonly onToggleEarlyStart: (phaseId: string, started: boolean) => void;
  readonly onUpdateDates: (phaseId: string, startDate: string, endDate: string) => void;
  readonly onUpdatePhaseDetails: (phaseId: string, title: string, deliverables: readonly string[]) => void;
  readonly onReorderPhases: (orderedPhaseIds: readonly string[]) => void;
  readonly onOpenTask: (taskId: string) => void;
  readonly onCreateDiscussion: (title: string, items: readonly string[], phaseId?: string | null) => Promise<void>;
  readonly onAddDiscussionReply: (discussionId: string, body: string) => Promise<void>;
  readonly onToggleDiscussionStatus: (discussionId: string) => Promise<void>;
}) {
  const [expandedId, setExpandedId] = useState<string>(props.focusPhaseId || props.phases[1]?.id || props.phases[0]?.id || "");
  useEffect(() => {
    if (props.focusPhaseId && props.phases.some((p) => p.id === props.focusPhaseId)) setExpandedId(props.focusPhaseId);
  }, [props.focusPhaseId, props.phases]);
  useEffect(() => {
    const active = props.phases.find((p) => p.id === expandedId);
    props.onFocusEditingTarget(active?.id ?? null, active?.title ?? null);
  }, [expandedId, props.phases, props.onFocusEditingTarget]);
  const span = computeProjectSpanMetrics(props.settings.project_start_date, props.settings.project_end_date, props.todayDate);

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
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <div className="small muted">全期時間進度條（紅線標示今日 {props.todayDate}）</div>
          <div className="gantt-legend">
            <span className="gantt-legend-item"><span className="status-dot in_progress" />進行中</span>
            <span className="gantt-legend-item"><span className="status-dot done" />已完成</span>
            <span className="gantt-legend-item"><span className="status-dot blocked" />卡關</span>
            <span className="gantt-legend-item"><span className="status-dot todo" />未來階段</span>
          </div>
        </div>
        <div className="gantt-track" style={{ overflow: "visible" }}>
          <div className="gantt-fill" style={{ left: 0, width: `${span.progressPct}%`, background: "var(--accent-soft)" }} />
          <div className="gantt-today-line" style={{ left: `${span.progressPct}%` }} title={`今日 ${props.todayDate}`} />
        </div>
      </div>

      <div className="timeline-list">
      {props.phases.map((phase, idx) => (
        <PhaseGanttRow
          key={phase.id}
          phase={phase}
          userEmail={props.userEmail}
          onlinePeers={props.onlinePeers}
          linkedTasks={props.tasks.filter((t) => t.phase_id === phase.id)}
          discussions={props.discussions.filter((d) => d.phase_id === phase.id)}
          settings={props.settings}
          todayDate={props.todayDate}
          canStartEarly={props.canStartEarly}
          canManageDates={props.canManageDates}
          canResolveDiscussion={props.canResolveDiscussion}
          expanded={expandedId === phase.id}
          canMoveUp={idx > 0}
          canMoveDown={idx < props.phases.length - 1}
          onMovePhase={(delta) => props.onReorderPhases(moveIdAt(props.phases, phase.id, delta))}
          onToggleExpand={() => setExpandedId(expandedId === phase.id ? "" : phase.id)}
          onToggleChecklist={(itemId) => props.onToggleChecklist(phase.id, itemId)}
          onAddChecklist={(title) => props.onAddChecklist(phase.id, title)}
          onUpdateChecklist={(itemId, title) => props.onUpdateChecklist(phase.id, itemId, title)}
          onDeleteChecklist={(itemId) => props.onDeleteChecklist(phase.id, itemId)}
          onReorderChecklist={(ids) => props.onReorderChecklist(phase.id, ids)}
          onToggleBlocked={(blocked, reason) => props.onToggleBlocked(phase.id, blocked, reason)}
          onToggleEarlyStart={(started) => {
            props.onToggleEarlyStart(phase.id, started);
            if (started) setExpandedId(phase.id);
          }}
          onUpdateDates={(s, e) => props.onUpdateDates(phase.id, s, e)}
          onUpdatePhaseDetails={(t, d) => props.onUpdatePhaseDetails(phase.id, t, d)}
          onOpenTask={props.onOpenTask}
          onCreateDiscussion={props.onCreateDiscussion}
          onAddDiscussionReply={props.onAddDiscussionReply}
          onToggleDiscussionStatus={props.onToggleDiscussionStatus}
        />
      ))}
      </div>
    </div>
  );
}
