/**
 * @file Pure domain types, privacy classification, and AI summary/export builders for online team chat.
 */

export type ChatMessageKind = "general" | "focus";

export interface ChatMessage {
  readonly id: string;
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

/**
 * Construct a validated ChatMessage record from sender info and raw input text.
 * @param params Sender identity, optional avatar ID, privacy kind, message text, and optional timestamp/ID.
 * @returns Normalized ChatMessage, or null if text is blank.
 */
export function buildChatMessage(params: {
  readonly id?: string;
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
 * @param maxMessages Maximum retained messages in memory (default 120).
 * @returns Deduplicated, chronologically sorted ChatMessage array.
 */
export function mergeChatMessages(
  existing: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
  maxMessages = 120,
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const msg of existing) byId.set(msg.id, msg);
  for (const msg of incoming) byId.set(msg.id, msg);
  const sorted = Array.from(byId.values()).sort((a, b) => a.created_at.localeCompare(b.created_at));
  return sorted.length > maxMessages ? sorted.slice(sorted.length - maxMessages) : sorted;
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
 * General private messages are strictly excluded from AI summarization.
 * @param messages Decrypted chat messages list.
 * @param projectTitle Active project title for document header.
 * @returns Structured Markdown summary ready for saving or AI bundle import.
 */
export function buildChatAiSummaryMarkdown(
  messages: readonly ChatMessage[],
  projectTitle = "腦中的小怪獸製造所",
): string {
  const focusItems = messages.filter((m) => !m.locked && m.kind === "focus");
  const dateStr = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    `# ${projectTitle} — 線上聊天 AI 重點整理 (${dateStr})`,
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
    bundle_title: `聊天室重點整理 (${dateStr})`,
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
