/**
 * @file Inline quick-assign button and member picker for Kanban cards and TaskTable rows.
 */
import { useState } from "react";
import type { MemberProfile, Task } from "../../../domain/types.ts";

/**
 * Render a "我來指派" toggle button with an inline member-pill picker for quick task assignment.
 * @param props Target task, team member profiles, and assignee toggle callback.
 * @returns QuickAssignButton JSX.
 */
export function QuickAssignButton(props: {
  readonly task: Task;
  readonly members: readonly MemberProfile[];
  readonly onToggleAssignee: (task: Task, email: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const assignable = props.members.filter((m) => m.role !== "advisor" && m.is_active);

  return (
    <span style={{ position: "relative", display: "inline-flex" }} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        style={{ padding: "2px 8px", fontSize: 11.5 }}
        onClick={() => setOpen((v) => !v)}
      >
        我來指派
      </button>
      {open ? (
        <div
          className="card stack"
          style={{
            position: "absolute",
            right: 0,
            bottom: "calc(100% + 6px)",
            zIndex: 30,
            minWidth: 210,
            padding: 10,
            gap: 8,
            boxShadow: "0 10px 28px rgba(0,0,0,0.14)",
          }}
        >
          <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
            <span className="eyebrow">點選指派組員</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: "1px 6px", fontSize: 11 }}
              onClick={() => setOpen(false)}
            >
              完成
            </button>
          </div>
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {assignable.map((m) => {
              const active = props.task.assignees.includes(m.email);
              return (
                <button
                  key={m.email}
                  type="button"
                  className={`btn btn-sm ${active ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => props.onToggleAssignee(props.task, m.email)}
                >
                  {m.nickname}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </span>
  );
}
