/**
 * @file Pure domain types, multi-room access/membership helpers, and AI summary/export builders for team chat.
 */
import type { MemberProfile } from "./types.ts";

export type ChatMessageKind = "general" | "focus";
export type ChatRoomKind = "all" | "direct" | "group";

export interface ChatRoom {
  readonly id: string;
  readonly kind: ChatRoomKind;
  readonly name: string;
  readonly members: readonly string[];
  readonly created_by: string;
  readonly created_at: string;
}

export interface ChatMessage {
  readonly id: string;
  readonly room_id?: string;
  readonly sender_email: string;
  readonly sender_name: string;
  readonly sender_nickname: string;
  readonly sender_avatar_id?: string;
  readonly kind?: ChatMessageKind;
  readonly text: string;
  readonly encrypted_payload?: string;
  readonly locked?: boolean;
  readonly created_at: string;
}

export const ALL_TEAM_ROOM: ChatRoom = Object.freeze({
  id: "all",
  kind: "all",
  name: "全體團隊頻道",
  members: [],
  created_by: "system",
  created_at: "2026-11-27T00:00:00.000Z",
});

/**
 * Build a deterministic 1-on-1 DM room ID so A->B and B->A always resolve to the same room.
 * @param members Member email addresses in the direct room.
 * @returns Deterministic `dm:<sorted>` ID string.
 */
export function buildDirectRoomId(members: readonly string[]): string {
  const sorted = Array.from(new Set(members.map((e) => e.trim().toLowerCase()).filter(Boolean))).sort();
  return `dm:${sorted.join("|")}`;
}

/**
 * Create a new direct (2-person) or group (3+ people) chat room with normalized member emails.
 * @param params Creator email, invited member emails, and optional custom room name.
 * @returns Normalized ChatRoom object.
 */
export function buildChatRoom(params: {
  readonly creatorEmail: string;
  readonly memberEmails: readonly string[];
  readonly name?: string;
}): ChatRoom {
  const unique = Array.from(
    new Set([params.creatorEmail, ...params.memberEmails].map((e) => e.trim().toLowerCase()).filter(Boolean)),
  ).sort();
  const cleanName = (params.name || "").trim();
  const kind: ChatRoomKind = unique.length <= 2 ? "direct" : "group";
  const id = kind === "direct" && unique.length === 2 && !cleanName
    ? buildDirectRoomId(unique)
    : (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `room-${crypto.randomUUID().slice(0, 8)}`
      : `room-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`);
  return {
    id,
    kind,
    name: cleanName,
    members: unique,
    created_by: params.creatorEmail.trim().toLowerCase(),
    created_at: new Date().toISOString(),
  };
}

/**
 * Add a team member to an existing direct/group room so they can view prior and future messages.
 * @param room Target ChatRoom.
 * @param memberEmail Email of the teammate to invite.
 * @returns Updated ChatRoom (upgrading `direct` to `group` when 3+ members exist).
 */
export function addMemberToRoom(room: ChatRoom, memberEmail: string): ChatRoom {
  if (room.kind === "all") return room;
  const clean = memberEmail.trim().toLowerCase();
  if (!clean || room.members.includes(clean)) return room;
  const nextMembers = [...room.members, clean];
  return {
    ...room,
    kind: nextMembers.length <= 2 ? "direct" : "group",
    members: nextMembers,
  };
}

/**
 * Check whether the signed-in member is allowed to access and decrypt a chat room.
 * @param room ChatRoom metadata.
 * @param userEmail Signed-in member email.
 * @returns True when room is `all` or userEmail is in `room.members`.
 */
export function canAccessRoom(room: ChatRoom, userEmail: string): boolean {
  if (room.kind === "all") return true;
  const clean = userEmail.trim().toLowerCase();
  return room.members.some((m) => m.toLowerCase() === clean);
}

/**
 * Resolve a friendly display title for a chat room based on member nicknames.
 * @param room ChatRoom metadata.
 * @param profiles Team member profiles list.
 * @param selfEmail Signed-in member email.
 * @returns Human-readable room title.
 */
export function resolveRoomTitle(
  room: ChatRoom,
  profiles: readonly MemberProfile[],
  selfEmail: string,
): string {
  if (room.kind === "all") return room.name || "全體團隊頻道";
  if (room.name) return room.name;
  const self = selfEmail.trim().toLowerCase();
  const others = room.members.filter((e) => e.toLowerCase() !== self);
  const targetEmails = others.length > 0 ? others : room.members;
  const names = targetEmails.map((email) => {
    const found = profiles.find((p) => p.email.toLowerCase() === email.toLowerCase());
    return found ? (found.nickname || found.display_name) : email.split("@")[0];
  });
  return room.kind === "group" ? `${names.join("、")} (${room.members.length}人)` : names.join("、");
}

/**
 * Filter chat messages belonging to a specific room ID (or a merged set of duplicate DM room IDs).
 * @param messages Complete unsealed chat messages array.
 * @param roomId Target room ID.
 * @param groupIds Optional set of room IDs to include together.
 * @returns Filtered ChatMessage array.
 */
export function filterMessagesByRoom(
  messages: readonly ChatMessage[],
  roomId: string,
  groupIds?: ReadonlySet<string>,
): ChatMessage[] {
  const target = roomId || "all";
  return messages.filter((m) => {
    const msgRoom = m.room_id || "all";
    return groupIds ? groupIds.has(msgRoom) : msgRoom === target;
  });
}

/**
 * Collapse duplicate 1-on-1 DM rooms between the same pair of members into one canonical room.
 * @param rooms Accessible chat rooms.
 * @returns Deduplicated room list preserving `all`, `group`, and one room per DM pair.
 */
export function dedupeDirectRooms(rooms: readonly ChatRoom[]): ChatRoom[] {
  const result: ChatRoom[] = [];
  const dmByKey = new Map<string, ChatRoom>();
  for (const room of rooms) {
    if (room.kind !== "direct" || room.members.length !== 2) {
      result.push(room);
      continue;
    }
    const key = buildDirectRoomId(room.members);
    const prev = dmByKey.get(key);
    if (!prev || (room.id.startsWith("dm:") && !prev.id.startsWith("dm:"))) {
      dmByKey.set(key, room);
    }
  }
  for (const dm of dmByKey.values()) {
    result.push(dm);
  }
  return result;
}

/**
 * Resolve all room IDs that belong to the same DM pair as `activeRoomId` so legacy duplicate DMs merge seamlessly.
 * @param rooms Accessible chat rooms.
 * @param activeRoomId Currently selected room ID.
 * @returns Set of room IDs to display in the active thread.
 */
export function resolveRoomGroupIds(rooms: readonly ChatRoom[], activeRoomId: string): Set<string> {
  const active = rooms.find((r) => r.id === activeRoomId);
  if (!active || active.kind !== "direct" || active.members.length !== 2) {
    return new Set([activeRoomId || "all"]);
  }
  const key = buildDirectRoomId(active.members);
  const ids = rooms
    .filter((r) => r.kind === "direct" && r.members.length === 2 && buildDirectRoomId(r.members) === key)
    .map((r) => r.id);
  return new Set(ids.length > 0 ? ids : [activeRoomId]);
}

/**
 * Construct a validated ChatMessage record from sender info and raw input text.
 * @param params Sender identity, room ID, optional avatar ID, privacy kind, and message text.
 * @returns Normalized ChatMessage, or null if text is blank.
 */
export function buildChatMessage(params: {
  readonly id?: string;
  readonly room_id?: string;
  readonly email: string;
  readonly display_name: string;
  readonly nickname: string;
  readonly avatar_id?: string;
  readonly kind?: ChatMessageKind;
  readonly text: string;
  readonly created_at?: string;
}): ChatMessage | null {
  const cleanText = params.text.trim();
  if (!cleanText) return null;
  const id = params.id || (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `chat-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`);
  return {
    id,
    room_id: params.room_id || "all",
    sender_email: params.email.trim().toLowerCase(),
    sender_name: params.display_name,
    sender_nickname: params.nickname || params.display_name,
    sender_avatar_id: params.avatar_id,
    kind: params.kind || "general",
    text: cleanText.slice(0, 800),
    created_at: params.created_at || new Date().toISOString(),
  };
}

/**
 * Merge incoming chat messages with existing list, deduplicating by ID and sorting chronologically.
 * @param existing Current chat messages array.
 * @param incoming Newly received or loaded chat messages.
 * @param maxMessages Maximum retained messages in memory (default 200).
 * @returns Deduplicated, chronologically sorted ChatMessage array.
 */
export function mergeChatMessages(
  existing: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
  maxMessages = 200,
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const msg of existing) byId.set(msg.id, msg);
  for (const msg of incoming) byId.set(msg.id, msg);
  const sorted = Array.from(byId.values()).sort((a, b) => a.created_at.localeCompare(b.created_at));
  return sorted.length > maxMessages ? sorted.slice(sorted.length - maxMessages) : sorted;
}

/**
 * Merge chat rooms lists, deduplicating by ID and keeping `ALL_TEAM_ROOM` first.
 * @param existing Current rooms array.
 * @param incoming Newly received rooms array.
 * @returns Deduplicated ChatRoom array.
 */
export function mergeChatRooms(existing: readonly ChatRoom[], incoming: readonly ChatRoom[]): ChatRoom[] {
  const byId = new Map<string, ChatRoom>();
  byId.set(ALL_TEAM_ROOM.id, ALL_TEAM_ROOM);
  for (const r of existing) byId.set(r.id, r);
  for (const r of incoming) byId.set(r.id, r);
  return Array.from(byId.values());
}

/**
 * Format an ISO timestamp string into compact HH:MM local time for chat bubbles.
 * @param isoTimestamp ISO 8601 timestamp string.
 * @returns Compact HH:MM string.
 */
export function formatChatTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return "--:--";
  return date.toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/**
 * Extract AI-curated project focus summary Markdown exclusively from `focus`-tagged unlocked messages.
 * @param messages Decrypted chat messages list (typically for the active room).
 * @param scopeTitle Room or project title for document header.
 * @returns Structured Markdown summary ready for saving or AI bundle import.
 */
export function buildChatAiSummaryMarkdown(
  messages: readonly ChatMessage[],
  scopeTitle = "腦中的小怪獸製造所",
): string {
  const focusItems = messages.filter((m) => !m.locked && m.kind === "focus");
  const dateStr = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    `# ${scopeTitle} — 線上聊天 AI 重點整理 (${dateStr})`,
    "",
    `> 本文件僅收錄標記為「專案重點」的討論；一般私密聊天已排除於 AI 整理之外。`,
    "",
    `## 1. 專案重點討論彙整 (${focusItems.length} 則)`,
    "",
  ];
  if (focusItems.length === 0) {
    lines.push("- （目前尚無標記為「專案重點」的訊息；一般閒聊已加密保存，未納入 AI 整理。）");
  } else {
    for (const item of focusItems) {
      lines.push(`- **[${item.created_at.slice(0, 16).replace("T", " ")}] ${item.sender_nickname}**：${item.text}`);
    }
  }
  const bundlePayload = {
    bundle_title: `${scopeTitle} 重點整理 (${dateStr})`,
    source: "team-chat-ai-summary",
    discussions: focusItems.slice(0, 8).map((item) => ({
      title: item.text.slice(0, 48),
      body: `${item.sender_nickname} 於聊天室提出：${item.text}`,
    })),
  };
  lines.push("", "## 2. 可匯入「AI 批次發佈匯入台」之結構化 JSON", "", "```json", JSON.stringify(bundlePayload, null, 2), "```", "");
  return lines.join("\n");
}

/**
 * Build a personal decrypted Markdown archive of all unlocked chat messages for local backup.
 * @param messages Chat messages list.
 * @param viewerName Signed-in member display name.
 * @returns Personal Markdown backup string.
 */
export function buildChatArchiveMarkdown(
  messages: readonly ChatMessage[],
  viewerName: string,
): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    `# 團隊加密聊天室個人備份 (${dateStr})`,
    "",
    `- 匯出帳號：${viewerName}`,
    `- 備註：一般聊天僅供個人保存，未送出至 AI 整理或 Audit Log。`,
    "",
  ];
  for (const msg of messages) {
    const tag = msg.kind === "focus" ? "[專案重點]" : "[一般]";
    const body = msg.locked ? "（尚未解密之加密訊息）" : msg.text;
    lines.push(`- ${msg.created_at.slice(0, 16).replace("T", " ")} ${tag} **${msg.sender_nickname}**：${body}`);
  }
  lines.push("");
  return lines.join("\n");
}
