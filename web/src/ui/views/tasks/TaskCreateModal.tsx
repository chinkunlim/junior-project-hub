/**
 * @file Modal form for creating a new task with assignees, due date, priority, and phase link.
 */
import { useState } from "react";
import type { CreateTaskInput } from "../../../adapters/repository.ts";
import type { MemberProfile, Phase, TaskPriority } from "../../../domain/types.ts";
import { ModalShell } from "../../components/UiStates.tsx";

/**
 * Render the Create New Task modal dialog.
 * @param props Open state, team members, phases, close callback, and submit handler.
 * @returns ModalShell JSX.
 */
export function TaskCreateModal(props: {
  readonly open: boolean;
  readonly members: readonly MemberProfile[];
  readonly phases: readonly Phase[];
  readonly onClose: () => void;
  readonly onCreate: (input: CreateTaskInput) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueDate, setDueDate] = useState("");
  const [phaseId, setPhaseId] = useState("phase-2");
  const [tagsRaw, setTagsRaw] = useState("");
  const [assignees, setAssignees] = useState<string[]>([]);

  /**
   * Toggle assignee selection inside modal.
   * @param email Member email.
   */
  const toggleAssignee = (email: string) => {
    setAssignees((cur) => (cur.includes(email) ? cur.filter((x) => x !== email) : [...cur, email]));
  };

  /**
   * Validate and submit new task form.
   * @param e Form event.
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await props.onCreate({
      title: title.trim(),
      description: description.trim(),
      priority,
      due_date: dueDate || null,
      phase_id: phaseId || null,
      assignees,
      tags: tagsRaw.split(/[、,]/).map((t) => t.trim()).filter(Boolean),
    });
    setTitle("");
    setDescription("");
    setAssignees([]);
    props.onClose();
  };

  return (
    <ModalShell open={props.open} title="建立新任務" onClose={props.onClose}>
      <form className="stack" onSubmit={handleSubmit}>
        <label className="small">
          任務標題
          <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：完成 IRB 知情同意書終稿" />
        </label>
        <label className="small">
          詳細說明
          <textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="grid-2" style={{ gap: 10 }}>
          <label className="small">
            優先級
            <select className="select" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
              <option value="high">高 (high)</option>
              <option value="medium">中 (medium)</option>
              <option value="low">低 (low)</option>
            </select>
          </label>
          <label className="small">
            截止日期
            <input className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
        </div>
        <div className="grid-2" style={{ gap: 10 }}>
          <label className="small">
            關聯階段
            <select className="select" value={phaseId} onChange={(e) => setPhaseId(e.target.value)}>
              {props.phases.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </label>
          <label className="small">
            標籤（逗號分隔）
            <input className="input" value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="文獻, IRB" />
          </label>
        </div>
        <div className="stack" style={{ gap: 6 }}>
          <div className="small">指派組員（建立後自動依設定發送 Email 通知）</div>
          <div className="row" style={{ gap: 6 }}>
            {props.members.filter((m) => m.role !== "advisor").map((m) => (
              <button
                key={m.email}
                type="button"
                className={`btn btn-sm ${assignees.includes(m.email) ? "btn-primary" : "btn-ghost"}`}
                onClick={() => toggleAssignee(m.email)}
              >
                {m.nickname}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" className="btn btn-primary">建立並儲存任務</button>
      </form>
    </ModalShell>
  );
}
