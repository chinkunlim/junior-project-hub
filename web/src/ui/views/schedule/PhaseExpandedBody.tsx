/**
 * @file Expanded Gantt phase body: deliverables, linked schedule events, reorderable checklist and phase discussions.
 */
import { useEffect, useState } from "react";
import { type PhaseExecutionState } from "../../../domain/phaseState.ts";
import type { PresenceMember } from "../../../domain/presence.ts";
import { resolvePhaseChecklistTask } from "../../../domain/workSync.ts";
import type { Discussion, Phase, Task } from "../../../domain/types.ts";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { EditingConflictNotice } from "../../components/EditingConflictNotice.tsx";
import { PhaseDiscussionBox } from "./PhaseDiscussionBox.tsx";

/**
 * Compute a new ID order after shifting a target item one slot up or down.
 * @param items Ordered items containing `id`.
 * @param id Target item ID to move.
 * @param delta Direction (`-1` up, `1` down).
 * @returns Reordered array of item IDs.
 */
export function moveIdAt<T extends { readonly id: string }>(items: readonly T[], id: string, delta: -1 | 1): string[] {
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
export function PhaseExpandedBody(props: {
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
        <div key={item.id} className="row" style={{ justifyContent: "space-between", fontSize: 13, gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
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
              <label className="checklist-label" style={{ flex: "1 1 240px" }}>
                <input type="checkbox" checked={item.completed} onChange={() => props.onToggleChecklist(item.id)} />
                <span style={{ textDecoration: item.completed ? "line-through" : undefined }}>{item.title}</span>
              </label>
              <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                {(() => {
                  const linkedTask = resolvePhaseChecklistTask(props.phase.id, item.title, props.linkedTasks);
                  return linkedTask ? (
                    <button
                      type="button"
                      className={`pill-tag ${linkedTask.status === "done" ? "good" : "warn"}`}
                      style={{ border: "none", cursor: "pointer" }}
                      title="開啟連動任務卡"
                      onClick={() => props.onOpenTask(linkedTask.id)}
                    >
                      連動任務
                    </button>
                  ) : null;
                })()}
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
