/**
 * @file Dual-mode encrypted real-time team chat adapter (AES-GCM ciphertext at rest; account-bound decryption).
 */
import { createLogger } from "../config/logger.ts";
import { mergeChatMessages, type ChatMessage } from "../domain/chat.ts";
import { decryptChatText, encryptChatText, isEncryptedPayload } from "../domain/chatCrypto.ts";

const logger = createLogger("adapters/chatAdapter");
const CHAT_STORAGE_KEY = "jph_team_chat_v1";
const CHAT_CHANNEL_NAME = "jph-team-chat";

export interface TeamChatController {
  readonly loadInitial: (key: CryptoKey | null) => Promise<ChatMessage[]>;
  readonly send: (message: ChatMessage, key: CryptoKey | null) => Promise<ChatMessage>;
  readonly subscribe: (key: CryptoKey | null, listener: (messages: ChatMessage[]) => void) => () => void;
}

interface RealtimeChatChannel {
  on: (type: string, filter: Record<string, unknown>, cb: (payload: { payload?: ChatMessage }) => void) => RealtimeChatChannel;
  subscribe: (cb?: (status: string) => void) => RealtimeChatChannel;
  send: (payload: { type: string; event: string; payload: ChatMessage }) => Promise<unknown>;
  unsubscribe: () => Promise<unknown>;
}

interface SupabaseLikeChatClient {
  channel: (name: string, opts?: Record<string, unknown>) => RealtimeChatChannel;
  from?: (table: string) => {
    select: (cols: string) => {
      order: (col: string, opts: { ascending: boolean }) => {
        limit: (n: number) => Promise<{ data: ChatMessage[] | null; error: unknown }>;
      };
    };
    insert: (row: ChatMessage) => Promise<{ error: unknown }>;
  };
}

/**
 * Encrypt message text into `encrypted_payload` and strip plaintext before storage/transmission.
 * @param message Outgoing ChatMessage containing plaintext `text`.
 * @param key Account-unlocked AES-GCM CryptoKey.
 * @returns Wire-safe ChatMessage carrying ciphertext only.
 */
async function sealChatMessage(message: ChatMessage, key: CryptoKey | null): Promise<ChatMessage> {
  if (!key) return message;
  const cipher = await encryptChatText(message.text, key);
  return { ...message, text: "[encrypted]", encrypted_payload: cipher };
}

/**
 * Decrypt a stored ChatMessage using the active account's AES-GCM CryptoKey.
 * @param message Stored or received ChatMessage.
 * @param key Account-unlocked AES-GCM CryptoKey or null.
 * @returns ChatMessage with decrypted text, or `locked: true` when unauthorized.
 */
async function unsealChatMessage(message: ChatMessage, key: CryptoKey | null): Promise<ChatMessage> {
  const envelope = message.encrypted_payload || (isEncryptedPayload(message.text) ? message.text : "");
  if (!envelope) return { ...message, locked: false };
  if (!key) return { ...message, text: "已加密訊息（需登入授權帳號解密）", locked: true };
  const plain = await decryptChatText(envelope, key);
  if (plain === null) return { ...message, text: "已加密訊息（暗號不符或未授權）", locked: true };
  return { ...message, text: plain, locked: false };
}

/**
 * Decrypt an array of stored ChatMessages in order.
 * @param list Raw stored messages.
 * @param key Account-unlocked CryptoKey or null.
 * @returns Unsealed ChatMessage array.
 */
async function unsealList(list: readonly ChatMessage[], key: CryptoKey | null): Promise<ChatMessage[]> {
  return Promise.all(list.map((item) => unsealChatMessage(item, key)));
}

/**
 * Build friendly initial seed messages for Demo Mode.
 * @returns Array of seeded ChatMessage objects.
 */
function buildDemoSeedMessages(): ChatMessage[] {
  const now = Date.now();
  return [
    {
      id: "seed-chat-1",
      sender_email: "demo.alt1@example.edu",
      sender_name: "王小明",
      sender_nickname: "小明",
      sender_avatar_id: "plush-monster",
      kind: "focus",
      text: "這週五前要確認大三專題計畫書與同意書最終版，大家有修改意見可以直接標成「專案重點」發在這裡。",
      created_at: new Date(now - 1000 * 60 * 18).toISOString(),
    },
    {
      id: "seed-chat-2",
      sender_email: "demo.alt2@example.edu",
      sender_name: "陳小華",
      sender_nickname: "小華",
      sender_avatar_id: "ice-dragon",
      kind: "general",
      text: "收到！我選了冰晶小龍～一般閒聊都會加密而且不會進 AI 整理，大家可以放心聊。",
      created_at: new Date(now - 1000 * 60 * 7).toISOString(),
    },
  ];
}

/**
 * Read persisted demo chat messages from localStorage, falling back to seeded defaults.
 * @returns Array of stored ChatMessage objects.
 */
function readDemoChatMessages(): ChatMessage[] {
  if (typeof window === "undefined") return buildDemoSeedMessages();
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) {
      const seeded = buildDemoSeedMessages();
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : buildDemoSeedMessages();
  } catch (err) {
    logger.warn("failed to read demo chat messages", { err: String(err) });
    return buildDemoSeedMessages();
  }
}

/**
 * Write encrypted demo chat messages to localStorage.
 * @param messages Sealed chat messages array to persist.
 */
function writeDemoChatMessages(messages: readonly ChatMessage[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
  } catch (err) {
    logger.warn("failed to persist demo chat messages", { err: String(err) });
  }
}

/**
 * Attach BroadcastChannel and localStorage listeners for cross-tab demo chat sync.
 * @param channel Optional BroadcastChannel instance.
 * @param onIncoming Callback invoked with newly received sealed chat messages.
 * @returns Cleanup function detaching DOM and channel listeners.
 */
function attachDemoSyncListeners(
  channel: BroadcastChannel | null,
  onIncoming: (incoming: readonly ChatMessage[]) => void,
): () => void {
  /**
   * Handle incoming chat message from another browser tab via BroadcastChannel.
   * @param event BroadcastChannel message event.
   */
  const onBroadcast = (event: MessageEvent<ChatMessage>) => {
    if (event.data?.id) onIncoming([event.data]);
  };
  /**
   * Sync chat messages when localStorage is updated from another tab.
   * @param event Storage change event.
   */
  const onStorage = (event: StorageEvent) => {
    if (event.key === CHAT_STORAGE_KEY) onIncoming(readDemoChatMessages());
  };
  channel?.addEventListener("message", onBroadcast);
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    channel?.removeEventListener("message", onBroadcast);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/**
 * Open a BroadcastChannel for demo chat and unref it in Node test environments.
 * @returns BroadcastChannel instance or null when unsupported.
 */
function openDemoBroadcastChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  const channel = new BroadcastChannel(CHAT_CHANNEL_NAME);
  (channel as unknown as { unref?: () => void }).unref?.();
  return channel;
}

/**
 * Decrypt a sealed message array and broadcast it to all registered chat subscribers.
 * @param sealedList Sealed ChatMessage records.
 * @param key Account-unlocked CryptoKey or null.
 * @param listeners Active subscriber callbacks.
 */
async function broadcastUnsealed(
  sealedList: readonly ChatMessage[],
  key: CryptoKey | null,
  listeners: ReadonlySet<(next: ChatMessage[]) => void>,
): Promise<void> {
  const plainList = await unsealList(sealedList, key);
  for (const listener of listeners) listener(plainList);
}

/**
 * Create a Demo Mode encrypted chat controller backed by localStorage and BroadcastChannel.
 * @returns TeamChatController instance.
 */
function createDemoChatController(): TeamChatController {
  let sealedList = readDemoChatMessages();
  const listeners = new Set<(next: ChatMessage[]) => void>();
  let bc: BroadcastChannel | null = null;
  /** Return active BroadcastChannel, lazily opening one if needed. */
  const getChannel = () => (bc ??= openDemoBroadcastChannel());

  return {
    async loadInitial(key) {
      if (typeof window !== "undefined") sealedList = readDemoChatMessages();
      return unsealList(sealedList, key);
    },
    async send(message, key) {
      const sealed = await sealChatMessage(message, key);
      sealedList = mergeChatMessages(sealedList, [sealed]);
      writeDemoChatMessages(sealedList);
      await broadcastUnsealed(sealedList, key, listeners);
      getChannel()?.postMessage(sealed);
      return unsealChatMessage(sealed, key);
    },
    subscribe(key, listener) {
      listeners.add(listener);
      void unsealList(sealedList, key).then(listener);
      const detach = attachDemoSyncListeners(getChannel(), (incoming) => {
        sealedList = mergeChatMessages(sealedList, incoming);
        void broadcastUnsealed(sealedList, key, listeners);
      });
      return () => { listeners.delete(listener); detach(); if (listeners.size === 0 && bc) { bc.close(); bc = null; } };
    },
  };
}

/**
 * Fetch persisted chat history from Supabase `chat_messages` if table exists.
 * @param client Authenticated SupabaseClient instance.
 * @returns Array of loaded sealed ChatMessage rows, or empty array on fallback.
 */
async function fetchInitialSupabaseMessages(client: SupabaseLikeChatClient): Promise<ChatMessage[]> {
  if (typeof client.from !== "function") return [];
  try {
    const { data, error } = await client
      .from("chat_messages")
      .select("id,sender_email,sender_name,sender_nickname,sender_avatar_id,kind,text,encrypted_payload,created_at")
      .order("created_at", { ascending: true })
      .limit(100);
    return !error && Array.isArray(data) ? data : [];
  } catch (err) {
    logger.debug("chat_messages table unavailable; using realtime broadcast only", { err: String(err) });
    return [];
  }
}

/**
 * Persist a sealed chat message to Supabase `chat_messages` when available.
 * @param client Authenticated SupabaseClient instance.
 * @param sealed Sealed ChatMessage record containing ciphertext.
 */
async function persistSupabaseMessage(client: SupabaseLikeChatClient, sealed: ChatMessage): Promise<void> {
  if (typeof client.from !== "function") return;
  try {
    await client.from("chat_messages").insert(sealed);
  } catch (err) {
    logger.debug("chat_messages insert skipped; broadcast delivered", { err: String(err) });
  }
}

/**
 * Create a Live Mode encrypted chat controller backed by Supabase Realtime Broadcast and `chat_messages`.
 * @param client Authenticated SupabaseClient instance.
 * @returns TeamChatController instance.
 */
function createSupabaseChatController(client: SupabaseLikeChatClient): TeamChatController {
  let sealedList: ChatMessage[] = [];
  const listeners = new Set<(next: ChatMessage[]) => void>();
  const channel = client.channel(CHAT_CHANNEL_NAME, { config: { broadcast: { self: false } } });

  return {
    async loadInitial(key) {
      const loaded = await fetchInitialSupabaseMessages(client);
      if (loaded.length > 0) sealedList = mergeChatMessages(sealedList, loaded);
      const plainList = await unsealList(sealedList, key);
      for (const listener of listeners) listener(plainList);
      return plainList;
    },
    async send(message, key) {
      const sealed = await sealChatMessage(message, key);
      sealedList = mergeChatMessages(sealedList, [sealed]);
      await broadcastUnsealed(sealedList, key, listeners);
      await channel.send({ type: "broadcast", event: "chat_message", payload: sealed });
      await persistSupabaseMessage(client, sealed);
      return unsealChatMessage(sealed, key);
    },
    subscribe(key, listener) {
      listeners.add(listener);
      void unsealList(sealedList, key).then(listener);
      channel
        .on("broadcast", { event: "chat_message" }, ({ payload }) => {
          if (!payload?.id) return;
          sealedList = mergeChatMessages(sealedList, [payload]);
          void broadcastUnsealed(sealedList, key, listeners);
        })
        .subscribe((status) => { if (status === "SUBSCRIBED") logger.info("Supabase Realtime team chat subscribed"); });
      return () => { listeners.delete(listener); void channel.unsubscribe(); };
    },
  };
}

/**
 * Create a TeamChatController using Supabase Realtime when available, otherwise Demo localStorage/BroadcastChannel.
 * @param sharedClient Optional authenticated SupabaseClient shared from repository.
 * @returns TeamChatController instance.
 */
export function createTeamChatController(sharedClient?: unknown): TeamChatController {
  const client = sharedClient as SupabaseLikeChatClient | undefined;
  if (client && typeof client.channel === "function") {
    return createSupabaseChatController(client);
  }
  return createDemoChatController();
}
