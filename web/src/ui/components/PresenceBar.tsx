/**
 * @file Compact Topbar online member pill and modal showing where each member is viewing or editing.
 */
import { useState } from "react";
import type { PresenceMember } from "../../domain/presence.ts";
import { MonsterAvatarImg } from "./MonsterAvatarImg.tsx";
import { ModalShell } from "./UiStates.tsx";

/**
 * Render Topbar pill summarizing online count & nicknames, expanding into a detailed team location modal.
 * @param props Active online members array and current user's email.
 * @returns PresenceBar JSX.
 */
export function PresenceBar(props: {
  readonly peers: readonly PresenceMember[];
  readonly selfEmail: string;
}) {
  const [open, setOpen] = useState(false);
  const count = props.peers.length || 1;
  const previewNames = props.peers.slice(0, 3).map((p) => p.nickname || p.display_name).join("、");

  return (
    <>
      <button
        type="button"
        className="pill-tag good"
        style={{ cursor: "pointer", gap: 6 }}
        aria-label="檢視線上成員與編輯狀態"
        onClick={() => setOpen(true)}
      >
        <i className="dot" />
        <span>線上 {count} 人{previewNames ? `（${previewNames}${count > 3 ? "…" : ""}）` : ""}</span>
      </button>

      <ModalShell open={open} title={`目前線上成員與即時編輯位置 (${count})`} onClose={() => setOpen(false)}>
        <div className="stack" style={{ gap: 8 }}>
          {props.peers.map((p) => {
            const isSelf = p.email.toLowerCase() === props.selfEmail.toLowerCase();
            return (
              <div key={p.email} className="subcard row" style={{ justifyContent: "space-between", fontSize: 13 }}>
                <div className="row" style={{ gap: 10 }}>
                  <MonsterAvatarImg email={p.email} avatarId={p.avatar_id} size={36} />
                  <div className="stack" style={{ gap: 4 }}>
                    <div className="row" style={{ gap: 6 }}>
                      <strong>{p.display_name}（{p.nickname}）</strong>
                      {isSelf ? <span className="pill-tag good">目前本人</span> : null}
                      <span className="pill-tag">{p.role}</span>
                    </div>
                    <div className="small muted">
                      所在頁面：<strong>{p.view_label}</strong>
                      {p.editing_target_title ? ` · 正在檢視／修改「${p.editing_target_title}」` : " · 瀏覽中"}
                    </div>
                  </div>
                </div>
                <span className={`pill-tag ${p.editing_target_id ? "warn" : ""}`}>
                  {p.editing_target_id ? "編輯中" : "線上"}
                </span>
              </div>
            );
          })}
        </div>
      </ModalShell>
    </>
  );
}
