/**
 * @file Four-column drag-and-drop and click-enabled Kanban board for Tasks.
 */
import { useState } from "react";
import type { MemberProfile, Task, TaskStatus } from "../../../domain/types.ts";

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
  readonly onSelect: (taskId: string) => void;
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
          <span className={`status-dot ${props.task.blocked || isOverdue ? "blocked" : props.task.status}`} />
          <span className={`pill-tag ${props.task.blocked || isOverdue ? "danger" : props.task.priority === "high" ? "warn" : ""}`}>
            {props.task.blocked ? "卡關" : isOverdue ? "已逾期" : props.task.priority}
          </span>
          {waitingUpstream ? <span className="meta-text" style={{ color: "var(--warn)" }}>· 等前置任務</span> : null}
        </div>
        <span className="mono muted" style={{ fontSize: 11.5 }}>{props.task.due_date || "無期限"}</span>
      </div>
      <div style={{ fontWeight: 600, fontSize: 14 }}>{props.task.title}</div>
      <div className="small muted" style={{ marginTop: 6 }}>
        {formatAssignees(props.task.assignees, props.members)}
        {props.task.subtasks.length ? ` · 子任務 ${doneSubs}/${props.task.subtasks.length}` : ""}
      </div>
    </div>
  );
}

/**
 * Render the 4-column Kanban board supporting drag-and-drop status transitions.
 * @param props Filtered tasks, selected ID, member profiles, and callbacks.
 * @returns Kanban board JSX.
 */
export function TaskKanban(props: {
  readonly tasks: readonly Task[];
  readonly selectedTaskId: string;
  readonly members: readonly MemberProfile[];
  readonly todayDate: string;
  readonly onSelect: (taskId: string) => void;
  readonly onMoveStatus: (taskId: string, nextStatus: TaskStatus) => void;
}) {
  const [dragCol, setDragCol] = useState<TaskStatus | null>(null);
  return (
    <div className="kanban-4">
      {COLUMNS.map((col) => {
        const items = props.tasks.filter((t) => t.status === col.status);
        return (
          <div
            key={col.status}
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
                onSelect={props.onSelect}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
