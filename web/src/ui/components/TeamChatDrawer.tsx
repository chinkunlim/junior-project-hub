/**
 * @file Floating encrypted online team chat drawer with privacy classification, AI focus summary export, and avatar switcher.
 */
import { useEffect, useRef, useState } from "react";
import {
  buildChatAiSummaryMarkdown,
  buildChatArchiveMarkdown,
  formatChatTime,
  type ChatMessage,
  type ChatMessageKind,
} from "../../domain/chat.ts";
import type { PresenceMember } from "../../domain/presence.ts";
import type { MemberProfile } from "../../domain/types.ts";
import { MonsterAvatarImg } from "./MonsterAvatarImg.tsx";
import { MonsterPickerGrid } from "./MonsterPickerGrid.tsx";

/**
 * Trigger browser download of a Markdown text file.
 * @param filename Target download filename.
 * @param content Markdown text content.
 */
function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Render the encrypted real-time online team chat drawer with AI focus export and monster switcher.
 * @param props Open state, current user, avatar ID, peers, messages, passphrase, and callbacks.
 * @returns TeamChatDrawer JSX or null when closed.
 */
export function TeamChatDrawer(props: {
  readonly open: boolean;
  readonly user: MemberProfile;
  readonly avatarId?: string;
  readonly projectTitle: string;
  readonly peers: readonly PresenceMember[];
  readonly messages: readonly ChatMessage[];
  readonly customPassphrase: string;
  readonly onUpdatePassphrase: (passphrase: string) => Promise<void>;
  readonly onSendMessage: (text: string, kind: ChatMessageKind) => Promise<void>;
  readonly onSelectAvatar: (avatarId: string) => void;
  readonly onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [msgKind, setMsgKind] = useState<ChatMessageKind>("general");
  const [sending, setSending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [keyPanelOpen, setKeyPanelOpen] = useState(false);
  const [passInput, setPassInput] = useState(props.customPassphrase);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { setPassInput(props.customPassphrase); }, [props.customPassphrase]);
  useEffect(() => {
    if (!props.open || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [props.open, props.messages.length]);

  if (!props.open) return null;

  /**
   * Submit encrypted chat message with selected privacy classification.
   * @param event Optional form submit event.
   */
  const handleSend = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      await props.onSendMessage(clean, msgKind);
      setDraft("");
    } finally {
      setSending(false);
    }
  };

  const today = new Date().toISOString().slice(0, 10);
  const focusCount = props.messages.filter((m) => !m.locked && m.kind === "focus").length;

  return (
    <aside className="chat-drawer" aria-label="在線團隊加密聊天室">
      <div className="chat-head">
        <div className="row" style={{ gap: 8 }}>
          <MonsterAvatarImg email={props.user.email} avatarId={props.avatarId} size={34} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>在線小怪獸加密聊天</div>
            <div className="small muted">{props.peers.length || 1} 位在線 · 綁定帳號 AES-GCM</div>
          </div>
        </div>
        <div className="row" style={{ gap: 4 }}>
          <button type="button" className={`btn btn-sm ${keyPanelOpen ? "btn-soft" : "btn-ghost"}`} onClick={() => setKeyPanelOpen((p) => !p)}>暗號</button>
          <button type="button" className={`btn btn-sm ${pickerOpen ? "btn-soft" : "btn-ghost"}`} onClick={() => setPickerOpen((p) => !p)}>換怪獸</button>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="關閉聊天室" onClick={props.onClose}>✕</button>
        </div>
      </div>

      {keyPanelOpen ? (
        <div className="chat-picker-panel stack" style={{ gap: 6 }}>
          <div className="small muted">僅已登入白名單帳號可解密；Admin 後台與 Audit Log 完全看不到內容。</div>
          <div className="row" style={{ gap: 6 }}>
            <input type="password" className="input" value={passInput} onChange={(e) => setPassInput(e.target.value)} placeholder="留空使用帳號預設金鑰，或輸入團隊暗號" />
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { void props.onUpdatePassphrase(passInput); setKeyPanelOpen(false); }}>套用</button>
          </div>
        </div>
      ) : null}

      {pickerOpen ? (
        <div className="chat-picker-panel">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <span className="small" style={{ fontWeight: 600 }}>點選你想代表的小怪獸頭像</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPickerOpen(false)}>完成</button>
          </div>
          <MonsterPickerGrid email={props.user.email} currentAvatarId={props.avatarId} compact onSelect={(id) => { props.onSelectAvatar(id); setPickerOpen(false); }} />
        </div>
      ) : null}

      <div className="chat-list" ref={listRef}>
        {props.messages.map((msg) => {
          const isSelf = msg.sender_email.toLowerCase() === props.user.email.toLowerCase();
          const avatarId = isSelf ? (props.avatarId || msg.sender_avatar_id) : msg.sender_avatar_id;
          return (
            <div key={msg.id} className={`chat-msg${isSelf ? " self" : ""}`}>
              {!isSelf ? <MonsterAvatarImg email={msg.sender_email} avatarId={avatarId} size={30} /> : null}
              <div className="chat-bubble-wrap">
                <div className="chat-meta">
                  <span>{msg.sender_nickname}</span>
                  <span>{formatChatTime(msg.created_at)}</span>
                  {msg.kind === "focus" ? <span className="pill-tag good" style={{ padding: "0 6px", fontSize: 10 }}>重點</span> : null}
                </div>
                <div className="chat-bubble">{msg.text}</div>
              </div>
              {isSelf ? <MonsterAvatarImg email={msg.sender_email} avatarId={avatarId} size={30} /> : null}
            </div>
          );
        })}
      </div>

      <div className="chat-export-bar">
        <button type="button" className="btn btn-soft btn-sm" onClick={() => downloadMarkdownFile(`chat-ai-summary-${today}.md`, buildChatAiSummaryMarkdown(props.messages, props.projectTitle))}>
          AI 整理重點 ({focusCount})
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadMarkdownFile(`chat-backup-${today}.md`, buildChatArchiveMarkdown(props.messages, props.user.display_name))}>
          下載個人保存
        </button>
      </div>

      <form className="chat-form stack" style={{ gap: 6, alignItems: "stretch" }} onSubmit={(e) => void handleSend(e)}>
        <div className="row" style={{ justifyContent: "space-between", fontSize: 11.5 }}>
          <label className="row" style={{ gap: 5, cursor: "pointer" }}>
            <input type="checkbox" checked={msgKind === "focus"} onChange={(e) => setMsgKind(e.target.checked ? "focus" : "general")} />
            <span>標為專案重點（供 AI 整理；未勾選則僅加密保存）</span>
          </label>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <input type="text" className="input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="輸入加密訊息，按 Enter 傳送…" maxLength={800} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={sending || !draft.trim()}>傳送</button>
        </div>
      </form>
    </aside>
  );
}
