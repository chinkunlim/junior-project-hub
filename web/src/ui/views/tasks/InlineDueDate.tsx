/**
 * @file Inline clickable due-date editor shared across Kanban cards, TaskTable rows, and TaskInspector.
 */
import { useEffect, useState } from "react";
import { buildTaskDueDatePatch } from "../../../domain/taskLabels.ts";
import type { Task } from "../../../domain/types.ts";

/**
 * Render a task's due date as a clickable pill that switches to an inline `<input type="date">` when editable.
 * @param props Task record, edit permission flag, optional empty label, and update callback.
 * @returns InlineDueDate JSX.
 */
export function InlineDueDate(props: {
  readonly task: Task;
  readonly editable: boolean;
  readonly emptyLabel?: string;
  readonly onUpdate: (taskId: string, patch: Partial<Task>) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(props.task.due_date ?? "");
  const fallback = props.emptyLabel ?? "無期限";

  useEffect(() => {
    setDraft(props.task.due_date ?? "");
  }, [props.task.id, props.task.due_date]);

  /**
   * Persist a new date string when valid and changed.
   * @param nextValue Raw `<input type="date">` string.
   */
  const commitDate = (nextValue: string) => {
    setDraft(nextValue);
    const patch = buildTaskDueDatePatch(props.task, nextValue);
    if (patch) props.onUpdate(props.task.id, patch);
  };

  if (!props.editable) {
    return <span className="mono muted" style={{ fontSize: 11.5 }}>{props.task.due_date || fallback}</span>;
  }

  if (editing) {
    return (
      <span className="row" style={{ gap: 4, flexWrap: "nowrap" }} onClick={(e) => e.stopPropagation()}>
        <input
          type="date"
          className="input"
          autoFocus
          aria-label={`修改「${props.task.title}」截止日期`}
          style={{ width: 132, padding: "2px 6px", fontSize: 11.5 }}
          value={draft}
          onChange={(e) => commitDate(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" || e.key === "Enter") {
              e.stopPropagation();
              setEditing(false);
            }
          }}
          onBlur={() => setEditing(false)}
        />
        {draft ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: "1px 5px", fontSize: 11 }}
            title="清除截止日期"
            aria-label="清除截止日期"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              commitDate("");
              setEditing(false);
            }}
          >
            ×
          </button>
        ) : null}
      </span>
    );
  }

  return (
    <button
      type="button"
      className="mono muted"
      title="點擊修改截止日期"
      aria-label={`修改「${props.task.title}」截止日期：${props.task.due_date || fallback}`}
      style={{
        background: "transparent",
        border: "none",
        borderBottom: "1px dashed currentColor",
        padding: "0 2px",
        fontSize: 11.5,
        cursor: "pointer",
        color: "inherit",
      }}
      onClick={(e) => {
        e.stopPropagation();
        setDraft(props.task.due_date ?? "");
        setEditing(true);
      }}
    >
      {props.task.due_date || fallback}
    </button>
  );
}
