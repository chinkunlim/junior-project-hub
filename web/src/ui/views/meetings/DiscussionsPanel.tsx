/**
 * @file Independent Discussion threads view (pre-loaded with 8 advisor decision items).
 */
import { useState } from "react";
import { hasPermission } from "../../../domain/permissions.ts";
import type { Discussion, MemberProfile, Task } from "../../../domain/types.ts";
import { Icon } from "../../components/Icons.tsx";
import { ResizableSplit } from "../../components/ResizableSplit.tsx";
import { EmptyState, ModalShell } from "../../components/UiStates.tsx";

/**
 * Render the Independent Discussions split view with thread replies and task conversion.
 * @param props Discussions array, active user, and discussion/task callbacks.
 * @returns Discussions JSX.
 */
export function DiscussionsPanel(props: {
  readonly discussions: readonly Discussion[];
  readonly tasks: readonly Task[];
  readonly user: MemberProfile;
  readonly onCreateDiscussion: (title: string, items: readonly string[]) => Promise<void>;
  readonly onAddReply: (discussionId: string, body: string) => Promise<void>;
  readonly onToggleStatus: (discussionId: string) => Promise<void>;
  readonly onConvertToTask: (discussionId: string, itemText: string) => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState(props.discussions[0]?.id ?? "");
  const [replyText, setReplyText] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newItemsText, setNewItemsText] = useState("");
  const selected = props.discussions.find((d) => d.id === selectedId) ?? props.discussions[0] ?? null;
  const linkedTasks = selected ? props.tasks.filter((t) => selected.converted_task_ids.includes(t.id)) : [];

  /**
   * Submit a reply message to the selected discussion thread.
   * @param e Form event.
   */
  const submitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim()) return;
    await props.onAddReply(selected.id, replyText);
    setReplyText("");
  };

  /**
   * Submit new cross-task discussion thread.
   * @param e Form event.
   */
  const submitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const items = newItemsText.split("\n").map((s) => s.trim()).filter(Boolean);
    await props.onCreateDiscussion(newTitle.trim(), items);
    setNewTitle("");
    setNewItemsText("");
    setModalOpen(false);
  };

  return (
    <>
      <ResizableSplit
        restoreLabel="展開討論議題詳情"
        main={
          <div className="card stack">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div>
                <div className="eyebrow">跨任務研究決策討論串</div>
                <div className="h2">獨立討論區（Discussions）</div>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
                <Icon name="plus" />
                發起新討論
              </button>
            </div>
            {props.discussions.map((disc) => (
              <button
                key={disc.id}
                type="button"
                className="subcard stack"
                style={{
                  textAlign: "left",
                  outline: selected?.id === disc.id ? "2px solid var(--accent)" : undefined,
                }}
                onClick={() => setSelectedId(disc.id)}
              >
                <div className="row" style={{ justifyContent: "space-between", width: "100%" }}>
                  <span className={`pill-tag ${disc.status === "resolved" ? "good" : "warn"}`}>
                    {disc.status === "resolved" ? "已定案" : "討論中"}
                  </span>
                  <span className="mono small muted">{disc.items.length} 項議題 · {disc.replies.length} 則回覆</span>
                </div>
                <div style={{ fontWeight: 700 }}>{disc.title}</div>
              </button>
            ))}
          </div>
        }
        side={
          selected ? (
            <div className="card stack">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="eyebrow">討論項目與定案追蹤</span>
                {hasPermission(props.user, "meetings.manage") ? (
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => props.onToggleStatus(selected.id)}>
                    {selected.status === "resolved" ? "重開討論" : "標記已定案"}
                  </button>
                ) : null}
              </div>
              <div className="h2">{selected.title}</div>
              <div className="stack" style={{ gap: 8 }}>
                {selected.items.map((item, idx) => (
                  <div key={idx} className="subcard row" style={{ justifyContent: "space-between", fontSize: 13 }}>
                    <span style={{ flex: 1 }}>{idx + 1}. {item}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => props.onConvertToTask(selected.id, item)}
                    >
                      轉建任務
                    </button>
                  </div>
                ))}
              </div>
              <div className="eyebrow" style={{ marginTop: 6 }}>已轉建任務雙向進度 ({linkedTasks.length})</div>
              {linkedTasks.map((t) => (
                <div key={t.id} className="subcard row" style={{ justifyContent: "space-between", fontSize: 12.5 }}>
                  <span>{t.title}</span>
                  <span className={`pill-tag ${t.status === "done" ? "good" : "warn"}`}>{t.status}</span>
                </div>
              ))}
              <div className="eyebrow" style={{ marginTop: 6 }}>組員討論串 ({selected.replies.length})</div>
              {selected.replies.map((rep) => (
                <div key={rep.id} className="subcard" style={{ fontSize: 13 }}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <strong>{rep.author_name}</strong>
                    <span className="mono small muted">{rep.created_at.slice(5, 16).replace("T", " ")}</span>
                  </div>
                  <div style={{ marginTop: 4 }}>{rep.body}</div>
                </div>
              ))}
              <form className="stack" onSubmit={submitReply}>
                <textarea className="textarea" placeholder="補充討論觀點或定案結論..." value={replyText} onChange={(e) => setReplyText(e.target.value)} />
                <button type="submit" className="btn btn-primary btn-sm">送出回覆</button>
              </form>
            </div>
          ) : (
            <div className="card"><EmptyState title="尚無討論議題" description="點選左上方發起跨任務決策討論。" /></div>
          )
        }
      />

      <ModalShell open={modalOpen} title="發起新討論議題" onClose={() => setModalOpen(false)}>
        <form className="stack" onSubmit={submitNew}>
          <label className="small">
            討論主題
            <input className="input" required value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
          </label>
          <label className="small">
            討論子項目（每行一項）
            <textarea className="textarea" value={newItemsText} onChange={(e) => setNewItemsText(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-primary">建立討論串</button>
        </form>
      </ModalShell>
    </>
  );
}
