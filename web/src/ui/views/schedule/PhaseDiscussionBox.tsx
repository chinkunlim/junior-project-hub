/**
 * @file Per-phase inline discussion thread box rendered inside Gantt phase details with resolution tracking.
 */
import { useState } from "react";
import { summarizePhaseDiscussions } from "../../../domain/phaseDiscussions.ts";
import type { Discussion, Phase } from "../../../domain/types.ts";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";

/**
 * Render one phase's discussion thread list, resolution badge, and inline reply form.
 * @param props Phase record, matching discussions, resolution permission, and discussion callbacks.
 * @returns Per-phase discussion card JSX.
 */
export function PhaseDiscussionBox(props: {
  readonly phase: Phase;
  readonly discussions: readonly Discussion[];
  readonly canResolve: boolean;
  readonly onCreateDiscussion: (title: string, items: readonly string[], phaseId?: string | null) => Promise<void>;
  readonly onAddReply: (discussionId: string, body: string) => Promise<void>;
  readonly onToggleStatus: (discussionId: string) => Promise<void>;
}) {
  const summary = summarizePhaseDiscussions(props.phase.id, props.discussions);
  const activeThread = summary.primary;
  const [replyText, setReplyText] = useState("");
  const [confirmReopen, setConfirmReopen] = useState(false);

  /**
   * Append a reply to this phase's active discussion thread.
   * @param e Form submission event.
   */
  const submitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim()) return;
    await props.onAddReply(activeThread.id, replyText);
    setReplyText("");
  };

  if (!activeThread) {
    return (
      <div className="subcard row" style={{ justifyContent: "space-between", fontSize: 12.5 }}>
        <span className="muted">此階段尚未開啟討論串</span>
        <button
          type="button"
          className="btn btn-soft btn-sm"
          onClick={() => void props.onCreateDiscussion(`${props.phase.title} — 階段討論串`, [], props.phase.id)}
        >
          開啟階段討論串
        </button>
      </div>
    );
  }

  return (
    <div className="subcard stack" style={{ gap: 8, background: "var(--surface-1)" }}>
      <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5 }}>
        <div className="row" style={{ gap: 6 }}>
          <strong>階段討論串（{summary.threads.length} 串 · {summary.totalReplies} 則回覆）</strong>
          <span className={`pill-tag ${summary.tone}`}>{summary.label}</span>
          {activeThread.status === "resolved" && activeThread.resolved_by ? (
            <span className="small muted">由 {activeThread.resolved_by} 確認解決</span>
          ) : null}
        </div>
        {props.canResolve ? (
          <button
            type="button"
            className={`btn btn-sm ${activeThread.status === "resolved" ? "btn-ghost" : "btn-soft"}`}
            onClick={() => (activeThread.status === "resolved" ? setConfirmReopen(true) : void props.onToggleStatus(activeThread.id))}
          >
            {activeThread.status === "resolved" ? "重開討論" : "標記已解決"}
          </button>
        ) : null}
      </div>

      {activeThread.replies.slice(-3).map((rep) => (
        <div key={rep.id} className="small" style={{ paddingLeft: 8, borderLeft: "2px solid var(--line)" }}>
          <strong>{rep.author_name}</strong>
          <span className="mono muted">（{rep.created_at.slice(5, 16).replace("T", " ")}）</span>：{rep.body}
        </div>
      ))}

      <form className="row" style={{ gap: 8 }} onSubmit={submitReply}>
        <input
          className="input"
          placeholder="在此階段討論串回覆進展或結論（同步顯示於討論區）..."
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
        />
        <button type="submit" className="btn btn-primary btn-sm">送出回覆</button>
      </form>

      <ConfirmDialog
        open={confirmReopen}
        title="確認重開階段討論串"
        message={`確定要將「${activeThread.title}」重新開啟為待解決狀態嗎？`}
        detailNote="重開後，總覽路線圖與進度報告將同步更新為「討論待解決」。"
        confirmLabel="確認重開"
        danger={false}
        onCancel={() => setConfirmReopen(false)}
        onConfirm={() => {
          void props.onToggleStatus(activeThread.id);
          setConfirmReopen(false);
        }}
      />
    </div>
  );
}
