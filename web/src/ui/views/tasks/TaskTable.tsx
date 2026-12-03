/**
 * @file Notion-style sortable Table view for Tasks with quick status selector.
 */
import { useState } from "react";
import type { MemberProfile, Task, TaskStatus } from "../../../domain/types.ts";
import { InlineDueDate } from "./InlineDueDate.tsx";
import { QuickAssignButton } from "./QuickAssignButton.tsx";
import { PRIORITY_LABEL } from "../../../domain/taskLabels.ts";

type SortKey = "title" | "status" | "priority" | "due_date";

/**
 * Render sortable Notion-database style Task table.
 * @param props Tasks, selected ID, member list, and selection/status callbacks.
 * @returns Table wrapper JSX.
 */
export function TaskTable(props: {
  readonly tasks: readonly Task[];
  readonly selectedTaskId: string;
  readonly members: readonly MemberProfile[];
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
  const [sortBy, setSortBy] = useState<SortKey>("due_date");
  const [asc, setAsc] = useState(true);

  /**
   * Toggle sort column or reverse sort direction.
   * @param key Column sort key.
   */
  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setAsc(!asc);
      return;
    }
    setSortBy(key);
    setAsc(true);
  };

  const sorted = [...props.tasks].sort((a, b) => {
    const va = String(a[sortBy] ?? "9999-99-99");
    const vb = String(b[sortBy] ?? "9999-99-99");
    return asc ? va.localeCompare(vb) : vb.localeCompare(va);
  });

  return (
    <div className="table-wrap">
      <table className="clean-table">
        <thead>
          <tr>
            <th><button type="button" onClick={() => toggleSort("title")}>任務名稱</button></th>
            <th>負責人</th>
            <th><button type="button" onClick={() => toggleSort("status")}>狀態</button></th>
            <th><button type="button" onClick={() => toggleSort("priority")}>優先級</button></th>
            <th><button type="button" onClick={() => toggleSort("due_date")}>截止日</button></th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((t) => {
            const owners = t.assignees.map((e) => props.members.find((m) => m.email === e)?.nickname || e).join(", ") || "未指派";
            return (
              <tr
                key={t.id}
                className={t.id === props.selectedTaskId ? "is-selected" : undefined}
                style={{ cursor: "pointer" }}
                onClick={() => props.onSelect(t.id)}
              >
                <td><strong>{t.title}</strong></td>
                <td className="small muted">
                  <div className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <span>{owners}</span>
                    {props.canClaim && !t.assignees.includes(props.currentUserEmail) ? (
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        style={{ padding: "2px 8px", fontSize: 11.5 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          props.onClaim(t);
                        }}
                      >
                        認領
                      </button>
                    ) : null}
                    {props.canAssign ? (
                      <QuickAssignButton task={t} members={props.members} onToggleAssignee={props.onToggleAssignee} />
                    ) : null}
                  </div>
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <select
                    className="select"
                    style={{ width: "auto", padding: "3px 8px", fontSize: 12 }}
                    aria-label={`變更 ${t.title} 狀態`}
                    value={t.status}
                    onChange={(e) => props.onMoveStatus(t.id, e.target.value as TaskStatus)}
                  >
                    <option value="todo">待辦</option>
                    <option value="in_progress">進行中</option>
                    <option value="review">待審核</option>
                    <option value="done">已完成</option>
                  </select>
                </td>
                <td>
                  <span className="small" style={{ color: t.priority === "high" ? "var(--warn)" : "var(--muted)", fontWeight: t.priority === "high" ? 600 : 500 }}>
                    {PRIORITY_LABEL[t.priority]}
                  </span>
                </td>
                <td className="mono" onClick={(e) => e.stopPropagation()}>
                  <InlineDueDate task={t} editable={props.canEdit(t)} emptyLabel="—" onUpdate={props.onUpdateTask} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
