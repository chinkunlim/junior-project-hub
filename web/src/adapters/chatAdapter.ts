/**
 * @file Dual-mode encrypted multi-room team chat adapter (AES-GCM ciphertext at rest; late-joiner history via rooms).
 */
import { createLogger } from "../config/logger.ts";
import { ALL_TEAM_ROOM, mergeChatMessages, mergeChatRooms, type ChatMessage, type ChatRoom } from "../domain/chat.ts";
import { decryptChatText, encryptChatText, isEncryptedPayload } from "../domain/chatCrypto.ts";

const logger = createLogger("adapters/chatAdapter");
const CHAT_STORAGE_KEY = "jph_team_chat_v1";
const ROOMS_STORAGE_KEY = "jph_chat_rooms_v1";
const CHAT_CHANNEL_NAME = "jph-team-chat";

export interface TeamChatSnapshot {
  readonly rooms: ChatRoom[];
  readonly messages: ChatMessage[];
}

export interface TeamChatController {
  readonly loadInitial: (key: CryptoKey | null) => Promise<TeamChatSnapshot>;
  readonly send: (message: ChatMessage, key: CryptoKey | null) => Promise<ChatMessage>;
  readonly saveRoom: (room: ChatRoom) => Promise<void>;
  readonly subscribe: (key: CryptoKey | null, listener: (snapshot: TeamChatSnapshot) => void) => () => void;
}

interface RealtimeChatChannel {
  on: (type: string, filter: Record<string, unknown>, cb: (payload: { payload?: unknown }) => void) => RealtimeChatChannel;
  subscribe: (cb?: (status: string) => void) => RealtimeChatChannel;
  send: (payload: { type: string; event: string; payload: unknown }) => Promise<unknown>;
  unsubscribe: () => Promise<unknown>;
}

interface SupabaseLikeChatClient {
  channel: (name: string, opts?: Record<string, unknown>) => RealtimeChatChannel;
  from?: (table: string) => {
    select: (cols: string) => {
      order: (col: string, opts: { ascending: boolean }) => {
        limit: (n: number) => Promise<{ data: unknown[] | null; error: unknown }>;
      };
    };
    insert: (row: unknown) => Promise<{ error: unknown }>;
    upsert?: (row: unknown) => Promise<{ error: unknown }>;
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
      room_id: "all",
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
      room_id: "all",
      sender_email: "demo.alt2@example.edu",
      sender_name: "陳小華",
      sender_nickname: "小華",
      sender_avatar_id: "ice-dragon",
      kind: "general",
      text: "收到！我選了冰晶小龍～一般閒聊都會加密而且不會進 AI 整理，也可以單獨開兩人或多人小房間喔！",
      created_at: new Date(now - 1000 * 60 * 7).toISOString(),
    },
  ];
}

/**
 * Read persisted JSON array from localStorage safely.
 * @param storageKey localStorage key name.
 * @param fallback Default array returned when missing or invalid.
 * @returns Parsed array or fallback.
 */
function readStorageArray<T>(storageKey: string, fallback: T[]): T[] {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      window.localStorage.setItem(storageKey, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as T[]) : fallback;
  } catch (err) {
    logger.warn("failed to read demo chat storage", { storageKey, err: String(err) });
    return fallback;
  }
}

/**
 * Write JSON array to localStorage safely.
 * @param storageKey localStorage key name.
 * @param value Array payload to serialize.
 */
function writeStorageArray(storageKey: string, value: readonly unknown[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
  } catch (err) {
    logger.warn("failed to persist demo chat storage", { storageKey, err: String(err) });
  }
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
 * Attach BroadcastChannel and localStorage listeners for cross-tab demo chat & room sync.
 * @param channel Optional BroadcastChannel instance.
 * @param onMessage Callback invoked when a sealed message arrives.
 * @param onRoom Callback invoked when a room metadata update arrives.
 * @returns Cleanup function detaching DOM and channel listeners.
 */
function attachDemoSyncListeners(
  channel: BroadcastChannel | null,
  onMessage: (incoming: readonly ChatMessage[]) => void,
  onRoom: (incoming: readonly ChatRoom[]) => void,
): () => void {
  /**
   * Handle incoming BroadcastChannel sync event.
   * @param event BroadcastChannel message event.
   */
  const onBroadcast = (event: MessageEvent<{ type?: string; payload?: unknown }>) => {
    if (event.data?.type === "room" && event.data.payload) onRoom([event.data.payload as ChatRoom]);
    else if (event.data?.type === "msg" && event.data.payload) onMessage([event.data.payload as ChatMessage]);
  };
  /**
   * Sync chat messages or rooms when localStorage changes in another tab.
   * @param event Storage change event.
   */
  const onStorage = (event: StorageEvent) => {
    if (event.key === CHAT_STORAGE_KEY) onMessage(readStorageArray(CHAT_STORAGE_KEY, buildDemoSeedMessages()));
    if (event.key === ROOMS_STORAGE_KEY) onRoom(readStorageArray(ROOMS_STORAGE_KEY, [ALL_TEAM_ROOM]));
  };
  channel?.addEventListener("message", onBroadcast);
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    channel?.removeEventListener("message", onBroadcast);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/**
 * Decrypt messages and emit a complete TeamChatSnapshot to all subscribers.
 * @param rooms Current ChatRoom array.
 * @param sealedList Sealed ChatMessage array.
 * @param key Account-unlocked CryptoKey or null.
 * @param listeners Registered subscriber callbacks.
 */
async function broadcastSnapshot(
  rooms: readonly ChatRoom[],
  sealedList: readonly ChatMessage[],
  key: CryptoKey | null,
  listeners: ReadonlySet<(snapshot: TeamChatSnapshot) => void>,
): Promise<void> {
  const plainList = await unsealList(sealedList, key);
  const snapshot: TeamChatSnapshot = { rooms: [...rooms], messages: plainList };
  for (const listener of listeners) listener(snapshot);
}

/** Mutable chat state shared by the Demo and Live controllers. */
interface ChatState {
  rooms: ChatRoom[];
  sealedList: ChatMessage[];
  activeKey: CryptoKey | null;
  readonly listeners: Set<(snapshot: TeamChatSnapshot) => void>;
}

/**
 * Create an empty-listener chat state.
 * @param rooms Initial ChatRoom array.
 * @param sealedList Initial sealed ChatMessage array.
 * @returns Fresh ChatState.
 */
function createChatState(rooms: ChatRoom[], sealedList: ChatMessage[]): ChatState {
  return { rooms, sealedList, activeKey: null, listeners: new Set() };
}

/**
 * Merge incoming sealed messages and/or rooms into state, then notify every subscriber.
 * @param state Chat state to update.
 * @param incoming Messages and rooms to merge (either may be empty).
 * @returns Promise resolved once subscribers received the new snapshot.
 */
function mergeAndEmit(state: ChatState, incoming: { messages?: readonly ChatMessage[]; rooms?: readonly ChatRoom[] }): Promise<void> {
  if (incoming.messages?.length) state.sealedList = mergeChatMessages(state.sealedList, incoming.messages);
  if (incoming.rooms?.length) state.rooms = mergeChatRooms(state.rooms, incoming.rooms);
  return broadcastSnapshot(state.rooms, state.sealedList, state.activeKey, state.listeners);
}

/**
 * Register a subscriber and send it the current snapshot immediately.
 * @param state Chat state.
 * @param key Account-unlocked CryptoKey or null.
 * @param listener Subscriber callback.
 */
function addListener(state: ChatState, key: CryptoKey | null, listener: (snapshot: TeamChatSnapshot) => void): void {
  state.activeKey = key;
  state.listeners.add(listener);
  void broadcastSnapshot(state.rooms, state.sealedList, key, new Set([listener]));
}

/**
 * Build a decrypted snapshot of the current state.
 * @param state Chat state.
 * @returns Rooms and decrypted messages.
 */
async function readSnapshot(state: ChatState): Promise<TeamChatSnapshot> {
  return { rooms: [...state.rooms], messages: await unsealList(state.sealedList, state.activeKey) };
}

/**
 * Read Demo rooms from localStorage.
 * @returns Merged ChatRoom array including the all-team room.
 */
function readDemoRooms(): ChatRoom[] {
  return mergeChatRooms([], readStorageArray(ROOMS_STORAGE_KEY, [ALL_TEAM_ROOM]));
}

/**
 * Read Demo sealed messages from localStorage.
 * @returns Sealed ChatMessage array (seeded when empty).
 */
function readDemoMessages(): ChatMessage[] {
  return readStorageArray(CHAT_STORAGE_KEY, buildDemoSeedMessages());
}

/**
 * Create a Demo Mode encrypted multi-room chat controller backed by localStorage and BroadcastChannel.
 * @returns TeamChatController instance.
 */
function createDemoChatController(): TeamChatController {
  const state = createChatState(readDemoRooms(), readDemoMessages());
  let bc: BroadcastChannel | null = null;
  /** Return active BroadcastChannel, lazily opening one if needed. */
  const getChannel = () => (bc ??= openDemoBroadcastChannel());
  return {
    async loadInitial(key) {
      state.activeKey = key;
      if (typeof window !== "undefined") { state.rooms = readDemoRooms(); state.sealedList = readDemoMessages(); }
      return readSnapshot(state);
    },
    async send(message, key) {
      state.activeKey = key;
      const sealed = await sealChatMessage(message, key);
      state.sealedList = mergeChatMessages(state.sealedList, [sealed]);
      writeStorageArray(CHAT_STORAGE_KEY, state.sealedList);
      await mergeAndEmit(state, {});
      getChannel()?.postMessage({ type: "msg", payload: sealed });
      return unsealChatMessage(sealed, key);
    },
    async saveRoom(room) {
      state.rooms = mergeChatRooms(state.rooms, [room]);
      writeStorageArray(ROOMS_STORAGE_KEY, state.rooms);
      await mergeAndEmit(state, {});
      getChannel()?.postMessage({ type: "room", payload: room });
    },
    subscribe(key, listener) {
      addListener(state, key, listener);
      const detach = attachDemoSyncListeners(getChannel(),
        (messages) => void mergeAndEmit(state, { messages }),
        (rooms) => void mergeAndEmit(state, { rooms }),
      );
      return () => { state.listeners.delete(listener); detach(); if (state.listeners.size === 0 && bc) { bc.close(); bc = null; } };
    },
  };
}

/**
 * Fetch persisted rooms and sealed messages from Supabase tables if available.
 * @param client Authenticated SupabaseClient instance.
 * @returns Loaded rooms and sealed messages arrays.
 */
async function fetchSupabaseChatData(client: SupabaseLikeChatClient): Promise<{ rooms: ChatRoom[]; messages: ChatMessage[] }> {
  if (typeof client.from !== "function") return { rooms: [ALL_TEAM_ROOM], messages: [] };
  try {
    const [roomsRes, msgsRes] = await Promise.all([
      client.from("chat_rooms").select("id,kind,name,members,created_by,created_at").order("created_at", { ascending: true }).limit(50),
      client.from("chat_messages").select("id,room_id,sender_email,sender_name,sender_nickname,sender_avatar_id,kind,text,encrypted_payload,created_at").order("created_at", { ascending: true }).limit(200),
    ]);
    return {
      rooms: !roomsRes.error && Array.isArray(roomsRes.data) ? (roomsRes.data as ChatRoom[]) : [ALL_TEAM_ROOM],
      messages: !msgsRes.error && Array.isArray(msgsRes.data) ? (msgsRes.data as ChatMessage[]) : [],
    };
  } catch (err) {
    logger.debug("chat tables unavailable; using realtime broadcast only", { err: String(err) });
    return { rooms: [ALL_TEAM_ROOM], messages: [] };
  }
}

type SupabaseChatChannel = ReturnType<SupabaseLikeChatClient["channel"]>;

/**
 * Open (or reuse) the team chat Realtime channel and route broadcasts into state.
 * @param client Authenticated SupabaseClient instance.
 * @param state Chat state receiving remote messages and rooms.
 * @returns The Realtime channel.
 */
function joinSupabaseChatChannel(client: SupabaseLikeChatClient, state: ChatState): SupabaseChatChannel {
  const ch = client.channel(CHAT_CHANNEL_NAME, { config: { broadcast: { self: false } } });
  const status = (ch as unknown as { state?: string }).state;
  if (status === "joined" || status === "joining") return ch;
  ch
    .on("broadcast", { event: "chat_message" }, ({ payload }) => { if (payload) void mergeAndEmit(state, { messages: [payload as ChatMessage] }); })
    .on("broadcast", { event: "chat_room" }, ({ payload }) => { if (payload) void mergeAndEmit(state, { rooms: [payload as ChatRoom] }); })
    .subscribe((s) => { if (s === "SUBSCRIBED") logger.info("Supabase Realtime team chat subscribed"); });
  return ch;
}

/**
 * Persist a chat row to Supabase; failures are logged because Realtime broadcast already delivered it.
 * Messages are append-only (insert); rooms may be edited (upsert when available).
 * @param client Authenticated SupabaseClient instance.
 * @param table Target table name.
 * @param row Row to write.
 */
async function persistChatRow(client: SupabaseLikeChatClient, table: "chat_messages" | "chat_rooms", row: ChatMessage | ChatRoom): Promise<void> {
  if (typeof client.from !== "function") return;
  const tbl = client.from(table);
  const write = table === "chat_rooms" && tbl.upsert ? tbl.upsert(row) : tbl.insert(row);
  try {
    const { error } = await write;
    if (error) logger.warn(`${table} persist rejected`, { err: String((error as { message?: string }).message ?? error) });
  } catch (err) {
    logger.warn(`${table} persist failed`, { err: String(err) });
  }
}

/**
 * Create a Live Mode encrypted multi-room chat controller backed by Supabase Realtime and tables.
 * @param client Authenticated SupabaseClient instance.
 * @returns TeamChatController instance.
 */
function createSupabaseChatController(client: SupabaseLikeChatClient): TeamChatController {
  const state = createChatState([ALL_TEAM_ROOM], []);
  let channel: SupabaseChatChannel | null = null;
  return {
    async loadInitial(key) {
      state.activeKey = key;
      const loaded = await fetchSupabaseChatData(client);
      await mergeAndEmit(state, loaded);
      return readSnapshot(state);
    },
    async send(message, key) {
      state.activeKey = key;
      const sealed = await sealChatMessage(message, key);
      await mergeAndEmit(state, { messages: [sealed] });
      if (channel) await channel.send({ type: "broadcast", event: "chat_message", payload: sealed });
      await persistChatRow(client, "chat_messages", sealed);
      return unsealChatMessage(sealed, key);
    },
    async saveRoom(room) {
      state.rooms = mergeChatRooms(state.rooms, [room]);
      if (channel) await channel.send({ type: "broadcast", event: "chat_room", payload: room });
      await persistChatRow(client, "chat_rooms", room);
    },
    subscribe(key, listener) {
      addListener(state, key, listener);
      const ch = joinSupabaseChatChannel(client, state);
      channel = ch;
      return () => { state.listeners.delete(listener); if (channel === ch) channel = null; void ch.unsubscribe(); };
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
  if (client && typeof client.channel === "function") return createSupabaseChatController(client);
  return createDemoChatController();
}
