/**
 * @file Announcements feed with pinning, deletion, and automatic Email notification trigger.
 */
import { useState } from "react";
import type { CreateAnnouncementInput } from "../../../adapters/repository.ts";
import { canModifyAnnouncement, hasPermission } from "../../../domain/permissions.ts";
import type { Announcement, MemberProfile } from "../../../domain/types.ts";
import { Icon } from "../../components/Icons.tsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { ModalShell } from "../../components/UiStates.tsx";

/**
 * Render Team Announcements center with permission-gated create, pin, and delete actions.
 * @param props Announcements array, active user, and mutation callbacks.
 * @returns Announcements JSX.
 */
export function AnnouncementsPanel(props: {
  readonly announcements: readonly Announcement[];
  readonly members: readonly MemberProfile[];
  readonly user: MemberProfile;
  readonly onCreate: (input: CreateAnnouncementInput) => Promise<void>;
  readonly onTogglePin: (id: string) => Promise<void>;
  readonly onDelete: (id: string) => Promise<void>;
  readonly onAcknowledge: (id: string) => Promise<void>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("重要期限");
  const [isPinned, setIsPinned] = useState(true);
  const [archiveTarget, setArchiveTarget] = useState<Announcement | null>(null);

  const sorted = [...props.announcements].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned));

  /**
   * Submit new announcement form.
   * @param e Form event.
   */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    await props.onCreate({ title: title.trim(), body: body.trim(), category, is_pinned: isPinned });
    setTitle("");
    setBody("");
    setModalOpen(false);
  };

  return (
    <div className="card stack" style={{ maxWidth: 880 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="eyebrow">置頂公告與全員 Email 推播</div>
          <div className="h2">專案公告中心</div>
        </div>
        {hasPermission(props.user, "announcements.create") ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
            <Icon name="plus" />
            發佈新公告
          </button>
        ) : null}
      </div>

      {sorted.map((ann) => {
        const canMod = canModifyAnnouncement(props.user, ann);
        return (
          <div key={ann.id} className="subcard stack" style={{ borderLeft: ann.is_pinned ? "3px solid var(--primary)" : undefined }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div className="row" style={{ gap: 8 }}>
                {ann.is_pinned ? <span className="pill-tag good">置頂公告</span> : null}
                <span className="meta-text">{ann.category}</span>
              </div>
              <span className="mono small muted">{ann.created_at.slice(0, 10)} · {ann.author_name}</span>
            </div>
            <div className="h2">{ann.title}</div>
            <p className="small muted">{ann.body}</p>
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div className="row" style={{ gap: 6 }}>
                {(() => {
                  const acked = ann.acknowledged_by ?? [];
                  const hasAcked = acked.includes(props.user.email);
                  const activeCount = props.members.filter((m) => m.is_active).length;
                  return (
                    <>
                      <button
                        type="button"
                        disabled={hasAcked}
                        className={`btn btn-sm ${hasAcked ? "btn-ghost" : "btn-soft"}`}
                        onClick={() => void props.onAcknowledge(ann.id)}
                      >
                        <Icon name="check" />
                        {hasAcked ? "已詳閱確認" : "我已詳閱確認"}
                      </button>
                      <span className="small muted mono">已確認 {acked.length}/{activeCount}</span>
                    </>
                  );
                })()}
              </div>
              {canMod ? (
                <div className="row">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => props.onTogglePin(ann.id)}>
                    <Icon name="pin" />
                    {ann.is_pinned ? "取消置頂" : "置頂公告"}
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => setArchiveTarget(ann)}>
                    <Icon name="trash" />
                    封存移除
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        );
      })}

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="確認封存移除公告"
        message={`確定要移除公告「${archiveTarget?.title ?? ""}」嗎？`}
        detailNote="資料不會自資料庫永久刪除，系統將改為歸檔封存並於介面隱藏，且寫入稽核日誌。"
        confirmLabel="確認封存移除"
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) void props.onDelete(archiveTarget.id);
          setArchiveTarget(null);
        }}
      />

      <ModalShell open={modalOpen} title="發佈專案公告" onClose={() => setModalOpen(false)}>
        <form className="stack" onSubmit={submit}>
          <label className="small">
            公告標題
            <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="small">
            分類
            <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} />
          </label>
          <label className="small">
            公告內文
            <textarea className="textarea" required value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
          <label className="row small">
            <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
            置頂公告並依資料庫規則通知全部白名單組員
          </label>
          <button type="submit" className="btn btn-primary">發佈公告</button>
        </form>
      </ModalShell>
    </div>
  );
}
