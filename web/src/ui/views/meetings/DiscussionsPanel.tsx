/**
 * @file Independent Discussion threads view (pre-loaded with 8 advisor decision items).
 */
import { useEffect, useState } from "react";
import { hasPermission } from "../../../domain/permissions.ts";
import type { PresenceMember } from "../../../domain/presence.ts";
import { resolveDiscussionItemTask } from "../../../domain/workSync.ts";
import type { Discussion, MemberProfile, Phase, Task } from "../../../domain/types.ts";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { EditingConflictNotice } from "../../components/EditingConflictNotice.tsx";
import { Icon } from "../../components/Icons.tsx";
import { MentionTextarea } from "../../components/MentionTextarea.tsx";
import { SketchPad } from "../../components/SketchPad.tsx";
import { EmptyState, ModalShell } from "../../components/UiStates.tsx";

const SAFE_SKETCH_RE = /^!\[手寫筆記\]\((data:image\/(?:png|webp);base64,[A-Za-z0-9+/=]+)\)$/;

/**
 * Render discussion reply text while safely displaying embedded Apple Pencil sketch images.
 * @param body Raw discussion reply body.
 * @returns Rendered JSX fragment.
 */
function renderReplyBody(body: string) {
  const lines = body.split("\n");
  return (
    <div className="stack" style={{ gap: 6, marginTop: 4 }}>
      {lines.map((line, idx) => {
        const match = line.trim().match(SAFE_SKETCH_RE);
        if (match) {
          return (
            <img
              key={idx}
              src={match[1]}
              alt="手寫筆記"
              style={{ maxWidth: "100%", borderRadius: 8, border: "1px solid var(--line)", background: "#fff" }}
            />
          );
        }
        return line ? <div key={idx}>{line}</div> : null;
      })}
    </div>
  );
}

/**
 * Render the Independent Discussions split view with thread replies and task conversion.
 * @param props Discussions array, active user, and discussion/task callbacks.
 * @returns Discussions JSX.
 */
export function DiscussionsPanel(props: {
  readonly discussions: readonly Discussion[];
  readonly phases: readonly Phase[];
  readonly tasks: readonly Task[];
  readonly members: readonly MemberProfile[];
  readonly user: MemberProfile;
  readonly onlinePeers: readonly PresenceMember[];
  readonly onFocusEditingTarget: (id: string | null, title: string | null) => void;
  readonly focusId?: string;
  readonly onCreateDiscussion: (title: string, items: readonly string[], phaseId?: string | null) => Promise<void>;
  readonly onAddReply: (discussionId: string, body: string) => Promise<void>;
  readonly onToggleStatus: (discussionId: string) => Promise<void>;
  readonly onConvertToTask: (discussionId: string, itemText: string) => Promise<void>;
  readonly onOpenTask?: (taskId: string) => void;
}) {
  const [phaseFilter, setPhaseFilter] = useState("all");
  const visibleDiscussions = props.discussions.filter((d) => (
    phaseFilter === "all" ? true : phaseFilter === "general" ? !d.phase_id : d.phase_id === phaseFilter
  ));
  const [selectedId, setSelectedId] = useState(props.focusId || props.discussions[0]?.id || "");
  useEffect(() => { if (props.focusId && props.discussions.some((d) => d.id === props.focusId)) setSelectedId(props.focusId); }, [props.focusId, props.discussions]);
  const [replyText, setReplyText] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newItemsText, setNewItemsText] = useState("");
  const [newPhaseId, setNewPhaseId] = useState("");
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  const selected = visibleDiscussions.find((d) => d.id === selectedId) ?? visibleDiscussions[0] ?? null;
  useEffect(() => { props.onFocusEditingTarget(selected?.id ?? null, selected?.title ?? null); }, [selected?.id, selected?.title, props.onFocusEditingTarget]);
  const linkedTasks = selected ? props.tasks.filter((t) => selected.converted_task_ids.includes(t.id)) : [];
  const canResolve = hasPermission(props.user, "meetings.manage") || hasPermission(props.user, "tasks.edit_own");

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
    await props.onCreateDiscussion(newTitle.trim(), items, newPhaseId || null);
    setNewTitle("");
    setNewItemsText("");
    setNewPhaseId("");
    setModalOpen(false);
  };

  return (
    <>
      <div className="discussions-split">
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
            <select
              className="select"
              aria-label="依階段篩選討論串"
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value)}
            >
              <option value="all">全部討論串（含階段與跨任務）</option>
              <option value="general">跨階段綜合討論</option>
              {props.phases.map((ph) => (
                <option key={ph.id} value={ph.id}>{ph.title}</option>
              ))}
            </select>
            {visibleDiscussions.map((disc) => {
              const linkedPhase = props.phases.find((ph) => ph.id === disc.phase_id);
              return (
                <button
                  key={disc.id}
                  type="button"
                  className={`subcard stack${selected?.id === disc.id ? " is-selected" : ""}`}
                  style={{ textAlign: "left" }}
                  onClick={() => setSelectedId(disc.id)}
                >
                  <div className="row" style={{ justifyContent: "space-between", width: "100%" }}>
                    <div className="row" style={{ gap: 8 }}>
                      <span className={`pill-tag ${disc.status === "resolved" ? "good" : "warn"}`}>
                        {disc.status === "resolved" ? "已解決" : "待解決（討論中）"}
                      </span>
                      {linkedPhase ? <span className="meta-text">{linkedPhase.title.split("：")[0]}</span> : null}
                    </div>
                    <span className="mono small muted">{disc.items.length} 項議題 · {disc.replies.length} 則回覆</span>
                  </div>
                  <div style={{ fontWeight: 700 }}>{disc.title}</div>
                </button>
              );
            })}
        </div>
        {selected ? (
            <div className="card stack">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <div className="row" style={{ gap: 6 }}>
                  <span className="eyebrow">討論項目與解決狀態</span>
                  {selected.status === "resolved" && selected.resolved_by ? (
                    <span className="small muted">（由 {selected.resolved_by} 確認解決）</span>
                  ) : null}
                </div>
                {canResolve ? (
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => (selected.status === "resolved" ? setConfirmReopen(true) : void props.onToggleStatus(selected.id))}
                  >
                    {selected.status === "resolved" ? "重開討論" : "標記已解決"}
                  </button>
                ) : null}
              </div>
              <div className="h2">{selected.title}</div>
              <EditingConflictNotice peers={props.onlinePeers} targetId={selected.id} selfEmail={props.user.email} />
              <div className="stack" style={{ gap: 8 }}>
                {selected.items.map((item, idx) => {
                  const matchedTask = resolveDiscussionItemTask(item, linkedTasks, props.tasks);
                  const statusLabel = matchedTask
                    ? (matchedTask.status === "done" ? "已完成" : matchedTask.status === "review" ? "待審核" : matchedTask.status === "in_progress" ? "進行中" : "待辦")
                    : null;
                  return (
                    <div key={idx} className="subcard row" style={{ justifyContent: "space-between", fontSize: 13 }}>
                      <span style={{ flex: 1 }}>{idx + 1}. {item}</span>
                      {matchedTask ? (
                        <button
                          type="button"
                          className={`pill-tag ${matchedTask.status === "done" ? "good" : "warn"}`}
                          style={{ border: "none", cursor: props.onOpenTask ? "pointer" : "default" }}
                          onClick={() => props.onOpenTask?.(matchedTask.id)}
                        >
                          已連動：{statusLabel}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => props.onConvertToTask(selected.id, item)}
                        >
                          轉建任務
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="eyebrow" style={{ marginTop: 6 }}>已轉建任務雙向進度 ({linkedTasks.length})</div>
              {linkedTasks.map((t) => {
                const label = t.status === "done" ? "已完成" : t.status === "review" ? "待審核" : t.status === "in_progress" ? "進行中" : "待辦";
                return (
                  <div key={t.id} className="flat-row row" style={{ justifyContent: "space-between", fontSize: 12.5 }}>
                    <span>{t.title}</span>
                    <span className={`pill-tag ${t.status === "done" ? "good" : "warn"}`}>{label}</span>
                  </div>
                );
              })}
              <div className="eyebrow" style={{ marginTop: 6 }}>組員討論串 ({selected.replies.length})</div>
              {selected.replies.map((rep) => (
                <div key={rep.id} className="subcard" style={{ fontSize: 13 }}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <strong>{rep.author_name}</strong>
                    <span className="mono small muted">{rep.created_at.slice(5, 16).replace("T", " ")}</span>
                  </div>
                  {renderReplyBody(rep.body)}
                </div>
              ))}
              <form className="stack" onSubmit={submitReply}>
                <MentionTextarea placeholder="補充討論觀點或定案結論（輸入 @ 可提及組員）..." members={props.members} value={replyText} onChange={setReplyText} />
                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <button type="submit" className="btn btn-primary btn-sm">送出回覆</button>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setSketchOpen(true)}>
                    Apple Pencil 手寫筆記
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="card"><EmptyState title="尚無討論議題" description="點選左上方發起跨任務決策討論。" /></div>
          )}
      </div>

      <ModalShell open={modalOpen} title="發起新討論議題" onClose={() => setModalOpen(false)}>
        <form className="stack" onSubmit={submitNew}>
          <label className="small">
            討論主題
            <input className="input" required value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
          </label>
          <label className="small">
            關聯專題階段（選填，與甘特圖雙向同步）
            <select className="select" value={newPhaseId} onChange={(e) => setNewPhaseId(e.target.value)}>
              <option value="">跨階段綜合討論（不限定階段）</option>
              {props.phases.map((ph) => (
                <option key={ph.id} value={ph.id}>{ph.title}</option>
              ))}
            </select>
          </label>
          <label className="small">
            討論子項目（每行一項）
            <textarea className="textarea" value={newItemsText} onChange={(e) => setNewItemsText(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-primary">建立討論串</button>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={confirmReopen}
        title="確認重開討論串"
        message={`確定要將「${selected?.title ?? ""}」重新開啟為待解決狀態嗎？`}
        detailNote="若此討論已關聯專題階段，甘特圖與總覽路線圖將同步顯示「討論待解決」。"
        confirmLabel="確認重開"
        danger={false}
        onCancel={() => setConfirmReopen(false)}
        onConfirm={() => {
          if (selected) void props.onToggleStatus(selected.id);
          setConfirmReopen(false);
        }}
      />

      <ModalShell open={sketchOpen} title="Apple Pencil 手寫筆記" onClose={() => setSketchOpen(false)}>
        <SketchPad
          saveLabel="附加至討論回覆並送出"
          onSaveImage={(dataUrl) => {
            if (!selected) return;
            const nextBody = `${replyText.trim() ? `${replyText.trim()}\n` : ""}![手寫筆記](${dataUrl})`;
            void props.onAddReply(selected.id, nextBody).then(() => {
              setReplyText("");
              setSketchOpen(false);
            });
          }}
        />
      </ModalShell>
    </>
  );
}
