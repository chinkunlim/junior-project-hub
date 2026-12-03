/**
 * @file Task Inspector side panel: subtasks, assignees, Drive links, blocked status, and @mention comments.
 */
import { useEffect, useState } from "react";
import { uploadDriveFile } from "../../../adapters/driveBridge.ts";
import { canEditTask, hasPermission } from "../../../domain/permissions.ts";
import type { PresenceMember } from "../../../domain/presence.ts";
import type { MemberProfile, Phase, ProjectSettings, Task, TaskComment, TaskPriority, TaskStatus } from "../../../domain/types.ts";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { EditingConflictNotice } from "../../components/EditingConflictNotice.tsx";
import { Icon } from "../../components/Icons.tsx";
import { MentionTextarea } from "../../components/MentionTextarea.tsx";
import { EmptyState } from "../../components/UiStates.tsx";
import { InlineDueDate } from "./InlineDueDate.tsx";

/**
 * Render subtask checklist and quick-add input for a task.
 * @param props Task record, editable flag, and update callback.
 * @returns Subtasks subcard JSX.
 */
function TaskSubtasksBox(props: {
  readonly task: Task;
  readonly editable: boolean;
  readonly onUpdate: (patch: Partial<Task>) => void;
}) {
  const [newSub, setNewSub] = useState("");
  const doneCount = props.task.subtasks.filter((s) => s.done).length;

  /**
   * Append a new subtask item to the task.
   */
  const addSubtask = () => {
    if (!newSub.trim()) return;
    props.onUpdate({
      subtasks: [...props.task.subtasks, { id: `st-${Date.now()}`, title: newSub.trim(), done: false }],
    });
    setNewSub("");
  };

  return (
    <div className="stack" style={{ gap: 8, fontSize: 13 }}>
      <div style={{ fontWeight: 600 }}>子任務檢查清單 ({doneCount}/{props.task.subtasks.length})</div>
      {props.task.subtasks.map((sub) => (
        <label key={sub.id} className="row" style={{ gap: 8 }}>
          <input
            type="checkbox"
            checked={sub.done}
            disabled={!props.editable}
            onChange={() =>
              props.onUpdate({
                subtasks: props.task.subtasks.map((s) => (s.id === sub.id ? { ...s, done: !s.done } : s)),
              })
            }
          />
          <span style={{ textDecoration: sub.done ? "line-through" : undefined }}>{sub.title}</span>
        </label>
      ))}
      {props.editable ? (
        <div className="row" style={{ gap: 6 }}>
          <input
            className="input"
            placeholder="新增子任務..."
            value={newSub}
            onChange={(e) => setNewSub(e.target.value)}
          />
          <button type="button" className="btn btn-soft btn-sm" onClick={addSubtask}>新增</button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Render task comment thread with `@nickname` quick-insert mention helper.
 * @param props Task ID, existing comments, active members, and comment submit callback.
 * @returns Comments subcard JSX.
 */
function TaskCommentsBox(props: {
  readonly comments: readonly TaskComment[];
  readonly members: readonly MemberProfile[];
  readonly onAddComment: (body: string, attachmentUrl: string) => void;
}) {
  const [body, setBody] = useState("");
  const [attachment, setAttachment] = useState("");

  /**
   * Submit a new task comment.
   * @param e Form event.
   */
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    props.onAddComment(body, attachment);
    setBody("");
    setAttachment("");
  };

  return (
    <form className="stack" style={{ gap: 8 }} onSubmit={submit}>
      <div style={{ fontWeight: 600, fontSize: 13 }}>任務討論留言（支援 @提及）</div>
      {props.comments.map((c) => (
        <div key={c.id} className="card" style={{ padding: 10, borderRadius: 10 }}>
          <div className="row" style={{ justifyContent: "space-between", fontSize: 12 }}>
            <strong>{c.author_name}</strong>
            <span className="mono muted">{c.created_at.slice(5, 16).replace("T", " ")}</span>
          </div>
          <div className="small" style={{ marginTop: 4 }}>{c.body}</div>
          {c.attachment_url ? (
            <a className="small mono" href={c.attachment_url} target="_blank" rel="noreferrer">附件連結</a>
          ) : null}
        </div>
      ))}
      <div className="row" style={{ gap: 4 }}>
        {props.members.slice(0, 6).map((m) => (
          <button
            key={m.email}
            type="button"
            className="pill-tag"
            onClick={() => setBody((cur) => `${cur}${cur ? " " : ""}@${m.nickname} `)}
          >
            @{m.nickname}
          </button>
        ))}
      </div>
      <MentionTextarea
        placeholder="輸入 @ 可自動提示組員，或點上方膠囊快速 @提及..."
        members={props.members}
        value={body}
        onChange={setBody}
      />
      <input
        className="input"
        placeholder="選填：截圖或 Drive 連結 URL"
        value={attachment}
        onChange={(e) => setAttachment(e.target.value)}
      />
      <button type="submit" className="btn btn-primary btn-sm">送出留言</button>
    </form>
  );
}

/**
 * Read a browser File into base64 payload for GAS Google Drive upload.
 * @param file Selected browser File.
 * @returns Promise resolving to base64 payload string.
 */
function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
    reader.onerror = () => reject(new Error("檔案讀取失敗"));
    reader.readAsDataURL(file);
  });
}

/**
 * Render inline editor for task title, description, due date, and Drive attachments (with GAS upload).
 * @param props Task record, editable flag, project settings, toast notifier, and update handler.
 * @returns Basic fields & attachments subcard JSX.
 */
function TaskBasicFieldsBox(props: {
  readonly task: Task;
  readonly editable: boolean;
  readonly settings: ProjectSettings;
  readonly onUpdate: (patch: Partial<Task>) => void;
  readonly onNotify?: (msg: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(props.task.title);
  const [desc, setDesc] = useState(props.task.description);
  const [dueDate, setDueDate] = useState(props.task.due_date ?? "");
  const [newUrl, setNewUrl] = useState("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setTitle(props.task.title);
    setDesc(props.task.description);
    setDueDate(props.task.due_date ?? "");
    setEditing(false);
  }, [props.task.id, props.task.title, props.task.description, props.task.due_date]);

  /**
   * Persist edited title, description, and due date with optimistic lock.
   * @param e Form submit event.
   */
  const saveBasic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    props.onUpdate({ title: title.trim(), description: desc.trim(), due_date: dueDate || null, expected_updated_at: props.task.updated_at });
    setEditing(false);
  };

  /**
   * Upload selected file via GAS Drive Bridge and append URL into `task.drive_links`.
   * @param e File input change event.
   */
  const handleGasUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const base64 = await readFileAsBase64(file);
      const uploaded = await uploadDriveFile(props.settings, { name: file.name, mimeType: file.type || "application/octet-stream", base64 });
      props.onUpdate({ drive_links: [...props.task.drive_links, uploaded.url], expected_updated_at: props.task.updated_at });
      props.onNotify?.(`已上傳「${uploaded.title}」並掛載至任務附件`);
    } catch (err) {
      props.onNotify?.(err instanceof Error ? err.message : "GAS 上傳失敗");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  return (
    <div className="stack inspector-section" style={{ gap: 8 }}>
      {editing ? (
        <form className="stack" style={{ gap: 6 }} onSubmit={saveBasic}>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="任務標題" required />
          <textarea className="textarea" style={{ minHeight: 68 }} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="任務詳細說明" />
          <div className="row" style={{ gap: 6 }}>
            <input type="date" className="input" style={{ maxWidth: 170 }} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm">儲存</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>取消</button>
          </div>
        </form>
      ) : (
        <div className="stack" style={{ gap: 4 }}>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="h2" style={{ margin: 0 }}>{props.task.title}</div>
            {props.editable ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>編輯內容</button> : null}
          </div>
          <p className="small muted" style={{ margin: 0 }}>{props.task.description || "尚無詳細說明"}</p>
          <div className="row small mono muted" style={{ gap: 6 }}>
            <span>截止日期：</span>
            <InlineDueDate
              task={props.task}
              editable={props.editable}
              emptyLabel="未設定"
              onUpdate={(_id, patch) => props.onUpdate(patch)}
            />
          </div>
        </div>
      )}

      <div className="stack" style={{ gap: 4 }}>
        {props.task.drive_links.map((url) => (
          <div key={url} className="row" style={{ justifyContent: "space-between", fontSize: 12 }}>
            <a className="mono" href={url} target="_blank" rel="noreferrer">{url.slice(0, 42)}{url.length > 42 ? "..." : ""}</a>
            {props.editable ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => props.onUpdate({ drive_links: props.task.drive_links.filter((u) => u !== url), expected_updated_at: props.task.updated_at })}>移除</button>
            ) : null}
          </div>
        ))}
        {props.editable ? (
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <input className="input" style={{ flex: 1, minWidth: 150 }} placeholder="新增附件 URL..." value={newUrl} onChange={(e) => setNewUrl(e.target.value)} />
            <button type="button" className="btn btn-soft btn-sm" onClick={() => { if (!newUrl.trim()) return; props.onUpdate({ drive_links: [...props.task.drive_links, newUrl.trim()], expected_updated_at: props.task.updated_at }); setNewUrl(""); }}>加入連結</button>
            <label className="btn btn-ghost btn-sm" style={{ cursor: uploading ? "wait" : "pointer" }}>
              {uploading ? "上傳中..." : "GAS 上傳"}
              <input type="file" hidden disabled={uploading} onChange={(e) => void handleGasUpload(e)} />
            </label>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Render the complete right-hand Task Inspector panel.
 * @param props Selected task, comments, current user, members, and mutation callbacks.
 * @returns TaskInspector card JSX.
 */
export function TaskInspector(props: {
  readonly task: Task | null;
  readonly allTasks: readonly Task[];
  readonly onlinePeers: readonly PresenceMember[];
  readonly onFocusEditingTarget: (id: string | null, title: string | null) => void;
  readonly comments: readonly TaskComment[];
  readonly user: MemberProfile;
  readonly members: readonly MemberProfile[];
  readonly phases: readonly Phase[];
  readonly settings: ProjectSettings;
  readonly onUpdate: (taskId: string, patch: Partial<Task>) => void;
  readonly onDelete: (taskId: string) => void;
  readonly onAddComment: (taskId: string, body: string, attachmentUrl: string) => void;
  readonly onNotify?: (msg: string) => void;
}) {
  const [confirmArchive, setConfirmArchive] = useState(false);
  const { task, onFocusEditingTarget } = props;
  useEffect(() => { onFocusEditingTarget(task?.id ?? null, task?.title ?? null); }, [task?.id, task?.title, onFocusEditingTarget]);
  if (!task) return <div className="card"><EmptyState title="尚未選擇任務" description="點選左側看板卡片或列表列，即可檢視子任務、Drive 檔案與留言。" /></div>;
  const editable = canEditTask(props.user, task);
  const canAssign = hasPermission(props.user, "tasks.assign");
  const canDelete = hasPermission(props.user, "tasks.delete");
  /**
   * Toggle assignee membership on this task with optimistic lock stamp.
   * @param email Member email.
   */
  const toggleAssignee = (email: string) => props.onUpdate(task.id, { assignees: task.assignees.includes(email) ? task.assignees.filter((a) => a !== email) : [...task.assignees, email], expected_updated_at: task.updated_at });
  /**
   * Toggle an upstream blocking dependency task ID.
   * @param depId Upstream task ID.
   */
  const toggleDependency = (depId: string) => { const prev = task.blocked_by_task_ids ?? []; props.onUpdate(task.id, { blocked_by_task_ids: prev.includes(depId) ? prev.filter((id) => id !== depId) : [...prev, depId], expected_updated_at: task.updated_at }); };

  return (
    <div className="card stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="eyebrow">任務檢查器</span>
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void navigator.clipboard?.writeText(`${window.location.origin}${window.location.pathname}#view=tasks&id=${task.id}`)}><Icon name="link" />複製連結</button>
          {canDelete ? <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmArchive(true)}><Icon name="trash" />封存移除</button> : null}
        </div>
      </div>

      <EditingConflictNotice peers={props.onlinePeers} targetId={task.id} selfEmail={props.user.email} />
      <div className="inspector-section stack" style={{ gap: 10 }}>
        <div className="eyebrow">01 · 基本資訊與設定</div>
        <TaskBasicFieldsBox task={task} editable={editable} settings={props.settings} onUpdate={(p) => props.onUpdate(task.id, p)} onNotify={props.onNotify} />
      </div>

      <div className="inspector-section stack" style={{ gap: 10 }}>
        <div className="eyebrow">02 · 執行進度與指派</div>
        <div className="grid-2" style={{ gap: 10 }}>
          <label className="small">狀態<select className="select" disabled={!editable} value={task.status} onChange={(e) => props.onUpdate(task.id, { status: e.target.value as TaskStatus, expected_updated_at: task.updated_at })}><option value="todo">待辦</option><option value="in_progress">進行中</option><option value="review">待審核</option><option value="done">已完成</option></select></label>
          <label className="small">優先級<select className="select" disabled={!editable} value={task.priority} onChange={(e) => props.onUpdate(task.id, { priority: e.target.value as TaskPriority, expected_updated_at: task.updated_at })}><option value="high">高 (high)</option><option value="medium">中 (medium)</option><option value="low">低 (low)</option></select></label>
        </div>
        <label className="small">關聯專題階段（與甘特圖雙向連動）<select className="select" disabled={!editable} value={task.phase_id ?? ""} onChange={(e) => props.onUpdate(task.id, { phase_id: e.target.value || null, expected_updated_at: task.updated_at })}><option value="">未指定階段</option>{props.phases.map((ph) => <option key={ph.id} value={ph.id}>{ph.title}</option>)}</select></label>
        <div className="stack" style={{ gap: 6 }}>
          <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
            <div className="small" style={{ fontWeight: 600 }}>指派負責人</div>
            {props.user.role !== "advisor" && (hasPermission(props.user, "tasks.edit_own") || canAssign) && !task.assignees.includes(props.user.email) ? (
              <button type="button" className="btn btn-soft btn-sm" onClick={() => toggleAssignee(props.user.email)}>
                我來認領
              </button>
            ) : null}
          </div>
          <div className="row" style={{ gap: 6 }}>{props.members.filter((m) => m.role !== "advisor").map((m) => <button key={m.email} type="button" disabled={!canAssign} className={`btn btn-sm ${task.assignees.includes(m.email) ? "btn-primary" : "btn-ghost"}`} onClick={() => toggleAssignee(m.email)}>{m.nickname}</button>)}</div>
        </div>
        <label className="row small"><input type="checkbox" checked={task.blocked} disabled={!editable} onChange={(e) => props.onUpdate(task.id, { blocked: e.target.checked, expected_updated_at: task.updated_at })} /><span>標記此任務為卡關（自動彙整進日報/週報警示）</span></label>
      </div>

      <div className="inspector-section stack" style={{ gap: 8 }}>
        <div className="eyebrow">03 · 依賴與子任務</div>
        <div className="stack" style={{ gap: 6 }}>
          <div className="small" style={{ fontWeight: 600 }}>前置依賴任務（Blocked by）</div>
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>{props.allTasks.filter((other) => other.id !== task.id).slice(0, 6).map((other) => <button key={other.id} type="button" disabled={!editable} className={`btn btn-sm ${(task.blocked_by_task_ids ?? []).includes(other.id) ? "btn-primary" : "btn-ghost"}`} onClick={() => toggleDependency(other.id)}>{other.title.slice(0, 14)}{other.status === "done" ? " (已完成)" : ""}</button>)}</div>
        </div>
        <TaskSubtasksBox task={task} editable={editable} onUpdate={(p) => props.onUpdate(task.id, p)} />
      </div>

      <div className="inspector-section stack" style={{ gap: 8 }}>
        <div className="eyebrow">04 · 留言討論</div>
        <TaskCommentsBox comments={props.comments} members={props.members} onAddComment={(b, att) => props.onAddComment(task.id, b, att)} />
      </div>
      <ConfirmDialog open={confirmArchive} title="確認封存移除任務" message={`確定要移除任務「${task.title}」嗎？`} detailNote="系統不會永久刪除資料，而是於資料庫標記 archived_at/archived_by 歸檔封存並於介面隱藏，同時寫入不可竄改 Audit Log。" confirmLabel="確認封存移除" onCancel={() => setConfirmArchive(false)} onConfirm={() => { props.onDelete(task.id); setConfirmArchive(false); }} />
    </div>
  );
}
