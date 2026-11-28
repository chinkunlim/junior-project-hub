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
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { EditingConflictNotice } from "../../components/EditingConflictNotice.tsx";
import { PhaseDiscussionBox } from "./PhaseDiscussionBox.tsx";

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
 * Compute a new ID order after shifting a target item one slot up or down.
 * @param items Ordered items containing `id`.
 * @param id Target item ID to move.
 * @param delta Direction (`-1` up, `1` down).
 * @returns Reordered array of item IDs.
 */
function moveIdAt<T extends { readonly id: string }>(items: readonly T[], id: string, delta: -1 | 1): string[] {
  const ids = items.map((x) => x.id);
  const idx = ids.indexOf(id);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= ids.length) return ids;
  [ids[idx], ids[nextIdx]] = [ids[nextIdx], ids[idx]];
  return ids;
}

/**
 * Render inline phase date, title, deliverables editor (for schedule managers) and clickable linked tasks.
 * @param props Phase record, linked tasks, edit permission flag, and callbacks.
 * @returns Phase date & task links bar JSX.
 */
function PhaseScheduleLinksBar(props: {
  readonly phase: Phase;
  readonly linkedTasks: readonly Task[];
  readonly canManageDates: boolean;
  readonly onUpdateDates: (startDate: string, endDate: string) => void;
  readonly onUpdatePhaseDetails: (title: string, deliverables: readonly string[]) => void;
  readonly onOpenTask: (taskId: string) => void;
}) {
  const [startDate, setStartDate] = useState(props.phase.start_date);
  const [endDate, setEndDate] = useState(props.phase.end_date);
  const [editingDetails, setEditingDetails] = useState(false);
  const [titleDraft, setTitleDraft] = useState(props.phase.title);
  const [delivDraft, setDelivDraft] = useState(props.phase.deliverables.join("\n"));
  const linkedDone = props.linkedTasks.filter((t) => t.status === "done").length;

  useEffect(() => {
    setStartDate(props.phase.start_date);
    setEndDate(props.phase.end_date);
    setTitleDraft(props.phase.title);
    setDelivDraft(props.phase.deliverables.join("\n"));
  }, [props.phase.id, props.phase.start_date, props.phase.end_date, props.phase.title, props.phase.deliverables]);

  return (
    <div className="stack" style={{ gap: 6 }}>
      {props.linkedTasks.length > 0 ? (
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          <span className="small muted">關聯任務 ({linkedDone}/{props.linkedTasks.length})：</span>
          {props.linkedTasks.map((t) => (
            <button key={t.id} type="button" className="btn btn-ghost btn-sm" onClick={() => props.onOpenTask(t.id)}>
              {t.title}{t.status === "done" ? " (已完成)" : ""}
            </button>
          ))}
        </div>
      ) : null}
      {props.canManageDates ? (
        <div className="stack" style={{ gap: 6 }}>
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <span className="small muted">調整階段時程：</span>
            <input type="date" className="input" style={{ maxWidth: 150 }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <span className="small muted">~</span>
            <input type="date" className="input" style={{ maxWidth: 150 }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            <button type="button" className="btn btn-soft btn-sm" onClick={() => props.onUpdateDates(startDate, endDate)}>儲存時程</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingDetails((v) => !v)}>
              {editingDetails ? "取消編輯階段" : "編輯階段名稱 / 交付物"}
            </button>
          </div>
          {editingDetails ? (
            <form
              className="subcard stack"
              style={{ gap: 6 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!titleDraft.trim()) return;
                props.onUpdatePhaseDetails(titleDraft.trim(), delivDraft.split("\n").map((s) => s.trim()).filter(Boolean));
                setEditingDetails(false);
              }}
            >
              <input className="input" placeholder="階段名稱" value={titleDraft} onChange={(e) => setTitleDraft(e.target.value)} required />
              <textarea
                className="textarea"
                style={{ minHeight: 58 }}
                placeholder="交付項目（每行一項）"
                value={delivDraft}
                onChange={(e) => setDelivDraft(e.target.value)}
              />
              <div className="row" style={{ gap: 6 }}>
                <button type="submit" className="btn btn-primary btn-sm">儲存階段設定</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingDetails(false)}>取消</button>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Render expanded checklist items, early-start metadata/revert control, and blocked reason form.
 * @param props Phase record, execution state, permission flag, and mutation callbacks.
 * @returns Expanded phase panel JSX.
 */
function PhaseExpandedBody(props: {
  readonly phase: Phase;
  readonly userEmail: string;
  readonly onlinePeers: readonly PresenceMember[];
  readonly linkedTasks: readonly Task[];
  readonly discussions: readonly Discussion[];
  readonly state: PhaseExecutionState;
  readonly canStartEarly: boolean;
  readonly canManageDates: boolean;
  readonly canResolveDiscussion: boolean;
  readonly onToggleChecklist: (itemId: string) => void;
  readonly onAddChecklist: (title: string) => void;
  readonly onUpdateChecklist: (itemId: string, title: string) => void;
  readonly onDeleteChecklist: (itemId: string) => void;
  readonly onReorderChecklist: (orderedItemIds: readonly string[]) => void;
  readonly onToggleBlocked: (blocked: boolean, reason: string) => void;
  readonly onRevertEarly: () => void;
  readonly onUpdateDates: (startDate: string, endDate: string) => void;
  readonly onUpdatePhaseDetails: (title: string, deliverables: readonly string[]) => void;
  readonly onOpenTask: (taskId: string) => void;
  readonly onCreateDiscussion: (title: string, items: readonly string[], phaseId?: string | null) => Promise<void>;
  readonly onAddDiscussionReply: (discussionId: string, body: string) => Promise<void>;
  readonly onToggleDiscussionStatus: (discussionId: string) => Promise<void>;
}) {
  const [reason, setReason] = useState(props.phase.blocked_reason);
  const [confirmRevert, setConfirmRevert] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemTitle, setEditItemTitle] = useState("");
  const [newItemTitle, setNewItemTitle] = useState("");

  return (
    <div className="stack" style={{ gap: 8, paddingTop: 6, borderTop: "1px solid var(--line)" }}>
      <EditingConflictNotice peers={props.onlinePeers} targetId={props.phase.id} selfEmail={props.userEmail} />
      <PhaseScheduleLinksBar
        phase={props.phase}
        linkedTasks={props.linkedTasks}
        canManageDates={props.canManageDates}
        onUpdateDates={props.onUpdateDates}
        onUpdatePhaseDetails={props.onUpdatePhaseDetails}
        onOpenTask={props.onOpenTask}
      />
      {props.state.code === "early_started" ? (
        <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5 }}>
          <span className="muted">
            提前啟動進行前置作業{props.phase.started_by ? `（由 ${props.phase.started_by} 於 ${props.phase.started_at} 啟動）` : ""}
          </span>
          {props.state.canRevertEarly && props.canStartEarly ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmRevert(true)}>
              恢復為未來階段
            </button>
          ) : null}
        </div>
      ) : null}

      {props.phase.checklist.map((item, idx) => (
        <div key={item.id} className="row" style={{ justifyContent: "space-between", fontSize: 13, gap: 8, flexWrap: "wrap" }}>
          {editingItemId === item.id ? (
            <form
              className="row"
              style={{ flex: 1, gap: 6 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (editItemTitle.trim()) props.onUpdateChecklist(item.id, editItemTitle.trim());
                setEditingItemId(null);
              }}
            >
              <input className="input" style={{ flex: 1, minWidth: 180 }} value={editItemTitle} onChange={(e) => setEditItemTitle(e.target.value)} />
              <button type="submit" className="btn btn-primary btn-sm">儲存</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingItemId(null)}>取消</button>
            </form>
          ) : (
            <>
              <label className="row" style={{ gap: 8, flex: 1, cursor: "pointer" }}>
                <input type="checkbox" checked={item.completed} onChange={() => props.onToggleChecklist(item.id)} />
                <span style={{ textDecoration: item.completed ? "line-through" : undefined }}>{item.title}</span>
              </label>
              <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                <span className="mono muted" style={{ fontSize: 11.5 }}>
                  {item.completed && item.completed_by ? `由 ${item.completed_by} 完成 (${item.completed_at})` : "未完成"}
                </span>
                {props.canManageDates ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={idx === 0}
                      title="上移細項"
                      onClick={() => props.onReorderChecklist(moveIdAt(props.phase.checklist, item.id, -1))}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={idx === props.phase.checklist.length - 1}
                      title="下移細項"
                      onClick={() => props.onReorderChecklist(moveIdAt(props.phase.checklist, item.id, 1))}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => { setEditingItemId(item.id); setEditItemTitle(item.title); }}
                    >
                      編輯
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => props.onDeleteChecklist(item.id)}
                    >
                      刪除
                    </button>
                  </>
                ) : null}
              </div>
            </>
          )}
        </div>
      ))}

      {props.canManageDates ? (
        <form
          className="row"
          style={{ gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!newItemTitle.trim()) return;
            props.onAddChecklist(newItemTitle.trim());
            setNewItemTitle("");
          }}
        >
          <input className="input" style={{ maxWidth: 340 }} placeholder="＋ 新增此階段細項..." value={newItemTitle} onChange={(e) => setNewItemTitle(e.target.value)} />
          <button type="submit" className="btn btn-soft btn-sm">新增細項</button>
        </form>
      ) : null}

      <div className="row" style={{ gap: 8, paddingTop: 6 }}>
        <input className="input" style={{ maxWidth: 320 }} placeholder="若有卡關請輸入原因說明..." value={reason} onChange={(e) => setReason(e.target.value)} />
        <button type="button" className={`btn btn-sm ${props.phase.blocked ? "btn-soft" : "btn-danger"}`} onClick={() => props.onToggleBlocked(!props.phase.blocked, reason)}>
          {props.phase.blocked ? "解除卡關標記" : "標記階段卡關"}
        </button>
      </div>

      <PhaseDiscussionBox phase={props.phase} discussions={props.discussions} canResolve={props.canResolveDiscussion} onCreateDiscussion={props.onCreateDiscussion} onAddReply={props.onAddDiscussionReply} onToggleStatus={props.onToggleDiscussionStatus} />
      <ConfirmDialog open={confirmRevert} title="確認恢復為未來階段" message={`確定要取消「${props.phase.title}」的提前執行標記嗎？`} detailNote="系統將保留稽核紀錄並恢復為未來階段狀態。" confirmLabel="確認恢復" danger={false} onCancel={() => setConfirmRevert(false)} onConfirm={() => { props.onRevertEarly(); setConfirmRevert(false); }} />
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
