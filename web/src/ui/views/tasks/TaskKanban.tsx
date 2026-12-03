/**
 * @file Four-column drag-and-drop and click-enabled Kanban board for Tasks.
 */
import { useState } from "react";
import type { MemberProfile, Task, TaskStatus } from "../../../domain/types.ts";
import { InlineDueDate } from "./InlineDueDate.tsx";
import { QuickAssignButton } from "./QuickAssignButton.tsx";
import { PRIORITY_LABEL } from "../../../domain/taskLabels.ts";

const STATUS_COLOR: Record<TaskStatus, string> = {
  todo: "#94A3B8",
  in_progress: "#2B6CB0",
  review: "#D97757",
  done: "#2F855A",
};

const COLUMNS: readonly { readonly status: TaskStatus; readonly label: string }[] = [
  { status: "todo", label: "待辦 To-Do" },
  { status: "in_progress", label: "進行中" },
  { status: "review", label: "待審核" },
  { status: "done", label: "已完成" },
];

/**
 * Format assignee email array into readable nickname string.
 * @param emails Assignee email addresses.
 * @param members Active member profiles.
 * @returns Comma-separated nickname string.
 */
function formatAssignees(emails: readonly string[], members: readonly MemberProfile[]): string {
  if (!emails.length) return "未指派";
  return emails
    .map((e) => members.find((m) => m.email === e)?.nickname || e.split("@")[0])
    .join(", ");
}

/**
 * Render one draggable Kanban task card.
 * @param props Task record, selection state, member list, today date, and callbacks.
 * @returns Kanban card JSX.
 */
function KanbanCard(props: {
  readonly task: Task;
  readonly allTasks: readonly Task[];
  readonly selected: boolean;
  readonly members: readonly MemberProfile[];
  readonly todayDate: string;
  readonly currentUserEmail: string;
  readonly canClaim: boolean;
  readonly canAssign: boolean;
  readonly canEdit: (task: Task) => boolean;
  readonly onClaim: (task: Task) => void;
  readonly onToggleAssignee: (task: Task, email: string) => void;
  readonly onUpdateTask: (taskId: string, patch: Partial<Task>) => void;
  readonly onSelect: (taskId: string) => void;
  readonly onPointerDragStart: (taskId: string, e: React.PointerEvent<HTMLSpanElement>) => void;
}) {
  const isOverdue = props.task.status !== "done" && Boolean(props.task.due_date) && (props.task.due_date as string) < props.todayDate;
  const doneSubs = props.task.subtasks.filter((s) => s.done).length;
  const waitingUpstream = (props.task.blocked_by_task_ids ?? []).some(
    (depId) => props.allTasks.find((t) => t.id === depId)?.status !== "done",
  );
  const statusColor = props.task.blocked || isOverdue ? "#C53030" : STATUS_COLOR[props.task.status];

  return (
    <div
      className={`k-card${props.selected ? " on" : ""}`}
      style={{ borderLeft: `3px solid ${statusColor}`, "--card-accent": statusColor } as React.CSSProperties}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", props.task.id)}
      onClick={() => props.onSelect(props.task.id)}
    >
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <div className="row" style={{ gap: 6 }}>
          <span
            className="k-drag-handle"
            title="拖曳移動欄位（支援 Apple Pencil / 觸控）"
            onPointerDown={(e) => props.onPointerDragStart(props.task.id, e)}
            onClick={(e) => e.stopPropagation()}
          >
            ⠿
          </span>
          <span className={`status-dot ${props.task.blocked || isOverdue ? "blocked" : props.task.status}`} />
          {props.task.blocked || isOverdue ? (
            <span className="pill-tag danger">{props.task.blocked ? "卡關" : "已逾期"}</span>
          ) : null}
          <span className="meta-text" style={{ color: props.task.priority === "high" ? "var(--warn)" : undefined, fontWeight: props.task.priority === "high" ? 600 : 500 }}>
            {PRIORITY_LABEL[props.task.priority]}
          </span>
          {waitingUpstream ? <span className="meta-text" style={{ color: "var(--warn)" }}>· 等前置任務</span> : null}
        </div>
        <InlineDueDate task={props.task} editable={props.canEdit(props.task)} onUpdate={props.onUpdateTask} />
      </div>
      <div style={{ fontWeight: 600, fontSize: 14 }}>{props.task.title}</div>
      <div className="row" style={{ justifyContent: "space-between", marginTop: 6, gap: 6 }}>
        <span className="small muted">
          {formatAssignees(props.task.assignees, props.members)}
          {props.task.subtasks.length ? ` · 子任務 ${doneSubs}/${props.task.subtasks.length}` : ""}
        </span>
        <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
          {props.canClaim && !props.task.assignees.includes(props.currentUserEmail) ? (
            <button
              type="button"
              className="btn btn-soft btn-sm"
              style={{ padding: "2px 8px", fontSize: 11.5 }}
              onClick={(e) => {
                e.stopPropagation();
                props.onClaim(props.task);
              }}
            >
              我來認領
            </button>
          ) : null}
          {props.canAssign ? (
            <QuickAssignButton task={props.task} members={props.members} onToggleAssignee={props.onToggleAssignee} />
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Find the Kanban column status under a given viewport coordinate.
 * @param clientX Pointer clientX coordinate.
 * @param clientY Pointer clientY coordinate.
 * @returns Matching TaskStatus or null.
 */
function findColumnAtPoint(clientX: number, clientY: number): TaskStatus | null {
  if (typeof document === "undefined") return null;
  const hit = document.elementsFromPoint(clientX, clientY).find((el) => el.hasAttribute("data-kanban-col"));
  const status = hit?.getAttribute("data-kanban-col");
  return status === "todo" || status === "in_progress" || status === "review" || status === "done" ? status : null;
}

/**
 * Render the 4-column Kanban board supporting desktop drag-and-drop and Apple Pencil/touch pointer dragging.
 * @param props Filtered tasks, selected ID, member profiles, and callbacks.
 * @returns Kanban board JSX.
 */
export function TaskKanban(props: {
  readonly tasks: readonly Task[];
  readonly selectedTaskId: string;
  readonly members: readonly MemberProfile[];
  readonly todayDate: string;
  readonly currentUserEmail: string;
  readonly canClaim: boolean;
  readonly canAssign: boolean;
  readonly canEdit: (task: Task) => boolean;
  readonly onClaim: (task: Task) => void;
  readonly onToggleAssignee: (task: Task, email: string) => void;
  readonly onUpdateTask: (taskId: string, patch: Partial<Task>) => void;
  readonly onSelect: (taskId: string) => void;
  readonly onMoveStatus: (taskId: string, nextStatus: TaskStatus) => void;
}) {
  const [dragCol, setDragCol] = useState<TaskStatus | null>(null);
  const [pointerDragId, setPointerDragId] = useState<string | null>(null);

  /**
   * Start pointer-based card dragging from the card's touch/Apple Pencil grip handle.
   * @param taskId Task ID being dragged.
   * @param e PointerDown event from the grip handle.
   */
  const startPointerDrag = (taskId: string, e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setPointerDragId(taskId);
    /**
     * Track column under pointer during drag.
     * @param ev Window PointerEvent.
     */
    const onMove = (ev: PointerEvent) => setDragCol(findColumnAtPoint(ev.clientX, ev.clientY));
    /**
     * Finalize column drop on pointer release or cancel.
     * @param ev Window PointerEvent.
     */
    const onUp = (ev: PointerEvent) => {
      const targetCol = findColumnAtPoint(ev.clientX, ev.clientY);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDragCol(null);
      setPointerDragId(null);
      if (targetCol) props.onMoveStatus(taskId, targetCol);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return (
    <div className="kanban-4">
      {COLUMNS.map((col) => {
        const items = props.tasks.filter((t) => t.status === col.status);
        return (
          <div
            key={col.status}
            data-kanban-col={col.status}
            className="k-col"
            style={{ outline: dragCol === col.status ? "2px dashed var(--accent)" : undefined }}
            onDragOver={(e) => { e.preventDefault(); setDragCol(col.status); }}
            onDragLeave={() => setDragCol(null)}
            onDrop={(e) => {
              e.preventDefault();
              setDragCol(null);
              const draggedId = e.dataTransfer.getData("text/plain");
              if (draggedId) props.onMoveStatus(draggedId, col.status);
            }}
          >
            <div className="row" style={{ justifyContent: "space-between", fontSize: 13, fontWeight: 700 }}>
              <span className="row" style={{ gap: 6 }}>
                <span className={`status-dot ${col.status}`} />
                {col.label}
                {pointerDragId ? <span className="small muted">（拖放至此）</span> : null}
              </span>
              <span className="mono muted">{items.length}</span>
            </div>
            {items.map((task) => (
              <KanbanCard
                key={task.id}
                task={task}
                allTasks={props.tasks}
                selected={task.id === props.selectedTaskId}
                members={props.members}
                todayDate={props.todayDate}
                currentUserEmail={props.currentUserEmail}
                canClaim={props.canClaim}
                canAssign={props.canAssign}
                canEdit={props.canEdit}
                onClaim={props.onClaim}
                onToggleAssignee={props.onToggleAssignee}
                onUpdateTask={props.onUpdateTask}
                onSelect={props.onSelect}
                onPointerDragStart={startPointerDrag}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
