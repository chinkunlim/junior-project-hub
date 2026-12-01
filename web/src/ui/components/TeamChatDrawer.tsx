/**
 * @file Draggable bottom-right float-menu encrypted team chat supporting 1-on-1 DM, group invite, and all-team rooms.
 */
import { useEffect, useRef, useState } from "react";
import {
  buildChatAiSummaryMarkdown,
  buildChatArchiveMarkdown,
  formatChatTime,
  resolveRoomTitle,
  type ChatMessage,
  type ChatMessageKind,
  type ChatRoom,
} from "../../domain/chat.ts";
import type { PresenceMember } from "../../domain/presence.ts";
import type { MemberProfile } from "../../domain/types.ts";
import { Icon } from "./Icons.tsx";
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
 * Render the room selector lobby inside the floating chat menu.
 * @param props Rooms list, team members, online peers, self email, and room selection/creation callbacks.
 * @returns Lobby view JSX.
 */
function ChatLobbyView(props: {
  readonly rooms: readonly ChatRoom[];
  readonly members: readonly MemberProfile[];
  readonly peers: readonly PresenceMember[];
  readonly selfEmail: string;
  readonly onEnterRoom: (roomId: string) => void;
  readonly onCreateRoom: (memberEmails: readonly string[]) => Promise<void>;
}) {
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const others = props.members.filter((m) => m.email.toLowerCase() !== props.selfEmail.toLowerCase());

  /**
   * Toggle a teammate's selection state for starting a 1-on-1 or multi-person room.
   * @param email Teammate email address.
   */
  const toggleMember = (email: string) => {
    setSelectedEmails((prev) => (prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]));
  };

  return (
    <div className="chat-list stack" style={{ gap: 12 }}>
      <div className="subcard stack" style={{ gap: 8 }}>
        <div className="small" style={{ fontWeight: 700 }}>選擇聊天對象（單獨、兩人或多人）</div>
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {others.map((m) => {
            const active = selectedEmails.includes(m.email);
            const peer = props.peers.find((p) => p.email.toLowerCase() === m.email.toLowerCase());
            return (
              <button
                key={m.email}
                type="button"
                className={`btn btn-sm ${active ? "btn-primary" : "btn-ghost"}`}
                onClick={() => toggleMember(m.email)}
              >
                <MonsterAvatarImg email={m.email} avatarId={peer?.avatar_id} size={20} />
                <span>{m.nickname || m.display_name}</span>
              </button>
            );
          })}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={selectedEmails.length === 0}
            onClick={() => {
              const chosen = [...selectedEmails];
              setSelectedEmails([]);
              void props.onCreateRoom(chosen);
            }}
          >
            {selectedEmails.length > 1 ? `開始多人聊天 (${selectedEmails.length + 1}人)` : "開始私聊"}
          </button>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => props.onEnterRoom("all")}>
            進入全體團隊頻道
          </button>
        </div>
      </div>

      <div className="stack" style={{ gap: 6 }}>
        <div className="eyebrow">我的頻道與對話</div>
        {props.rooms.map((room) => (
          <button
            key={room.id}
            type="button"
            className="subcard row"
            style={{ justifyContent: "space-between", width: "100%", textAlign: "left", cursor: "pointer" }}
            onClick={() => props.onEnterRoom(room.id)}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>{resolveRoomTitle(room, props.members, props.selfEmail)}</div>
              <div className="small muted">{room.kind === "all" ? "全體成員皆可參與" : `${room.members.length} 人私人房間`}</div>
            </div>
            <span className="pill-tag">進入</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Render the draggable bottom-right float-menu chat FAB and expandable multi-room encrypted chat panel.
 * @param props Open state, toggle callback, user, avatar, projectTitle, members, rooms, messages, and callbacks.
 * @returns Draggable floating chat widget JSX.
 */
export function TeamChatDrawer(props: {
  readonly open: boolean;
  readonly onToggleOpen: () => void;
  readonly user: MemberProfile;
  readonly avatarId?: string;
  readonly projectTitle: string;
  readonly members: readonly MemberProfile[];
  readonly peers: readonly PresenceMember[];
  readonly rooms: readonly ChatRoom[];
  readonly activeRoomId: string;
  readonly unreadCount: number;
  readonly messages: readonly ChatMessage[];
  readonly customPassphrase: string;
  readonly onSelectRoom: (roomId: string) => void;
  readonly onCreateRoom: (memberEmails: readonly string[]) => Promise<void>;
  readonly onAddMemberToRoom: (memberEmail: string) => Promise<void>;
  readonly onUpdatePassphrase: (passphrase: string) => Promise<void>;
  readonly onSendMessage: (text: string, kind: ChatMessageKind) => Promise<void>;
  readonly onSelectAvatar: (avatarId: string) => void;
}) {
  const [stage, setStage] = useState<"lobby" | "room">("lobby");
  const [draft, setDraft] = useState("");
  const [msgKind, setMsgKind] = useState<ChatMessageKind>("general");
  const [sending, setSending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [keyPanelOpen, setKeyPanelOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [passInput, setPassInput] = useState(props.customPassphrase);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { setPassInput(props.customPassphrase); }, [props.customPassphrase]);
  useEffect(() => {
    if (props.open && stage === "room" && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [props.open, stage, props.messages.length]);

  useEffect(() => {
    if (!props.open) return undefined;
    /**
     * Close the floating chat panel when clicking outside the widget root.
     * @param event Pointer down event on document.
     */
    const onOutsidePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        props.onToggleOpen();
      }
    };
    document.addEventListener("pointerdown", onOutsidePointerDown);
    return () => document.removeEventListener("pointerdown", onOutsidePointerDown);
  }, [props.open, props.onToggleOpen]);

  /**
   * Start pointer drag tracking for the floating chat button or header.
   * @param event Pointer down event.
   */
  const onDragStart = (event: React.PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button:not(.chat-fab), input")) return;
    dragRef.current = { startX: event.clientX, startY: event.clientY, origX: offset.x, origY: offset.y, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  /**
   * Update floating menu position while dragging.
   * @param event Pointer move event.
   */
  const onDragMove = (event: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true;
    setOffset({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
  };

  /**
   * Finish drag tracking and toggle menu if pointer did not drag.
   * @param isFab True when triggered from the collapsed floating chat icon button.
   */
  const onDragEnd = (isFab: boolean) => {
    const moved = dragRef.current?.moved ?? false;
    dragRef.current = null;
    if (isFab && !moved) props.onToggleOpen();
  };

  /**
   * Submit encrypted chat message to the active room.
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

  const activeRoom = props.rooms.find((r) => r.id === props.activeRoomId) ?? props.rooms[0];
  const roomTitle = activeRoom ? resolveRoomTitle(activeRoom, props.members, props.user.email) : "全體團隊頻道";
  const inviteCandidates = activeRoom && activeRoom.kind !== "all"
    ? props.members.filter((m) => !activeRoom.members.includes(m.email.toLowerCase()))
    : [];
  const today = new Date().toISOString().slice(0, 10);
  const focusCount = props.messages.filter((m) => !m.locked && m.kind === "focus").length;

  return (
    <div ref={rootRef} className="float-chat-root" style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}>
      {!props.open ? (
        <button
          type="button"
          className={`chat-fab${props.unreadCount > 0 ? " has-unread" : ""}`}
          aria-label="開啟可拖動小怪獸聊天室"
          title="拖動調整位置 · 點擊選擇聊天對象"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={() => onDragEnd(true)}
        >
          <Icon name="chat" large />
          {props.unreadCount > 0 ? <span className="chat-fab-badge">{props.unreadCount}</span> : null}
        </button>
      ) : (
        <aside className="chat-drawer" aria-label="可拖動浮動聊天室">
          <div className="chat-head" style={{ cursor: "grab", touchAction: "none" }} onPointerDown={onDragStart} onPointerMove={onDragMove} onPointerUp={() => onDragEnd(false)}>
            <div className="row" style={{ gap: 8, minWidth: 0 }}>
              {stage === "room" ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setStage("lobby"); setInviteOpen(false); }}>←</button>
              ) : (
                <MonsterAvatarImg email={props.user.email} avatarId={props.avatarId} size={32} />
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {stage === "lobby" ? "小怪獸聊天室 · 選擇對象" : roomTitle}
                </div>
                <div className="small muted">{props.peers.length || 1} 位在線 · 可拖動視窗</div>
              </div>
            </div>
            <div className="row" style={{ gap: 4, flexWrap: "nowrap", flex: "none" }}>
              {stage === "room" && activeRoom?.kind !== "all" && inviteCandidates.length > 0 ? (
                <button type="button" className={`btn btn-sm ${inviteOpen ? "btn-soft" : "btn-ghost"}`} onClick={() => setInviteOpen((p) => !p)}>+ 加人</button>
              ) : null}
              <button type="button" className={`btn btn-sm ${keyPanelOpen ? "btn-soft" : "btn-ghost"}`} onClick={() => setKeyPanelOpen((p) => !p)}>暗號</button>
              <button type="button" className={`btn btn-sm ${pickerOpen ? "btn-soft" : "btn-ghost"}`} onClick={() => setPickerOpen((p) => !p)}>怪獸</button>
              <button type="button" className="btn btn-ghost btn-icon-circle" aria-label="縮小聊天室" onClick={props.onToggleOpen}><Icon name="close" /></button>
            </div>
          </div>

          {inviteOpen && inviteCandidates.length > 0 ? (
            <div className="chat-picker-panel stack" style={{ gap: 6 }}>
              <div className="small" style={{ fontWeight: 600 }}>拉人進來一起聊（加入後可看先前訊息）：</div>
              <div className="row" style={{ gap: 6 }}>
                {inviteCandidates.map((m) => (
                  <button key={m.email} type="button" className="btn btn-ghost btn-sm" onClick={() => { void props.onAddMemberToRoom(m.email); setInviteOpen(false); }}>
                    + {m.nickname || m.display_name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {keyPanelOpen ? (
            <div className="chat-picker-panel stack" style={{ gap: 6 }}>
              <div className="small muted">預設由伺服器權限保護：只有白名單內的房間成員讀得到訊息。若要端對端加密（連資料庫管理者也看不到內容），請與房間成員私下約定同一組暗號，每個人都在這裡輸入相同暗號。</div>
              <div className="row" style={{ gap: 6 }}>
                <input type="password" className="input" value={passInput} onChange={(e) => setPassInput(e.target.value)} placeholder="留空用帳號金鑰，或輸入暗號" />
                <button type="button" className="btn btn-primary btn-sm" onClick={() => { void props.onUpdatePassphrase(passInput); setKeyPanelOpen(false); }}>套用</button>
              </div>
            </div>
          ) : null}

          {pickerOpen ? (
            <div className="chat-picker-panel">
              <MonsterPickerGrid email={props.user.email} currentAvatarId={props.avatarId} compact onSelect={(id) => { props.onSelectAvatar(id); setPickerOpen(false); }} />
            </div>
          ) : null}

          {stage === "lobby" ? (
            <ChatLobbyView
              rooms={props.rooms}
              members={props.members}
              peers={props.peers}
              selfEmail={props.user.email}
              onEnterRoom={(roomId) => { props.onSelectRoom(roomId); setStage("room"); }}
              onCreateRoom={async (emails) => { await props.onCreateRoom(emails); setStage("room"); }}
            />
          ) : (
            <>
              <div className="chat-list" ref={listRef}>
                {props.messages.length === 0 ? (
                  <div className="small muted" style={{ textAlign: "center", padding: "32px 12px" }}>尚無對話紀錄，發送第一句話開始討論吧！</div>
                ) : (
                  props.messages.map((msg) => {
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
                  })
                )}
              </div>

              <div className="chat-export-bar">
                <button type="button" className="btn btn-soft btn-sm" onClick={() => downloadMarkdownFile(`chat-ai-summary-${today}.md`, buildChatAiSummaryMarkdown(props.messages, roomTitle))}>
                  AI 整理重點 ({focusCount})
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadMarkdownFile(`chat-backup-${today}.md`, buildChatArchiveMarkdown(props.messages, props.user.display_name))}>
                  下載個人保存
                </button>
              </div>

              <form className="chat-form stack" style={{ gap: 6, alignItems: "stretch" }} onSubmit={(e) => void handleSend(e)}>
                <label className="row" style={{ gap: 5, cursor: "pointer", fontSize: 11.5 }}>
                  <input type="checkbox" checked={msgKind === "focus"} onChange={(e) => setMsgKind(e.target.checked ? "focus" : "general")} />
                  <span>標為專案重點（供 AI 整理；未勾選則僅保存在聊天室）</span>
                </label>
                <div className="row" style={{ gap: 8 }}>
                  <input type="text" className="input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="輸入訊息，按 Enter 傳送…" maxLength={800} />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={sending || !draft.trim()}>傳送</button>
                </div>
              </form>
            </>
          )}
        </aside>
      )}
    </div>
  );
}
