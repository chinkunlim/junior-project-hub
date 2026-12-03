/**
 * @file Unit tests for Thiings.co monster avatar resolver, AES-GCM encrypted chat, and AI summary export.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createTeamChatController } from "../web/src/adapters/chatAdapter.ts";
import { MONSTER_AVATARS, resolveMemberAvatar } from "../web/src/domain/avatars.ts";
import {
  addMemberToRoom,
  buildChatAiSummaryMarkdown,
  buildChatArchiveMarkdown,
  buildChatMessage,
  buildChatRoom,
  canAccessRoom,
  dedupeDirectRooms,
  filterMessagesByRoom,
  formatChatTime,
  mergeChatMessages,
  resolveRoomGroupIds,
} from "../web/src/domain/chat.ts";
import { decryptChatText, deriveAccountBoundChatKey, encryptChatText, isEncryptedPayload } from "../web/src/domain/chatCrypto.ts";

test("Every monster avatar in MONSTER_AVATARS exists as a local webp asset", () => {
  assert.equal(MONSTER_AVATARS.length, 10);
  for (const monster of MONSTER_AVATARS) {
    const filePath = path.resolve("web/public/avatars/monsters", monster.filename);
    assert.ok(fs.existsSync(filePath), `missing monster asset: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 10_000, `empty monster asset: ${filePath}`);
  }
});

test("resolveMemberAvatar assigns unique defaults to all 6 members and supports custom switching", () => {
  const emails = [
    "demo.alt1@example.edu",
    "demo.alt2@example.edu",
    "demo.alt3@example.edu",
    "demo.alt4@example.edu",
    "demo.alt5@example.edu",
    "demo.alt6@example.edu",
    "advisor.alt@example.edu",
  ];
  const assignedIds = new Set(emails.map((email) => resolveMemberAvatar(email).id));
  assert.equal(assignedIds.size, emails.length);

  const switched = resolveMemberAvatar("demo.alt1@example.edu", "bogeyman", "/junior-project-hub/");
  assert.equal(switched.id, "bogeyman");
  assert.equal(switched.url, "/junior-project-hub/avatars/monsters/bogeyman.webp");

  const uploadedDataUrl = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";
  const custom = resolveMemberAvatar("demo.alt1@example.edu", uploadedDataUrl);
  assert.equal(custom.name, "自訂頭像");
  assert.equal(custom.url, uploadedDataUrl);

  const rejectedXss = resolveMemberAvatar("demo.alt1@example.edu", "data:image/svg+xml;base64,PHN2Zz4=");
  assert.equal(rejectedXss.id, "plush-monster");
});

test("AES-GCM chat encryption hides plaintext from storage/admin and only decrypts with matching key", async () => {
  const teamKey = await deriveAccountBoundChatKey("secret-monster-passphrase");
  const wrongKey = await deriveAccountBoundChatKey("admin-without-passphrase");
  const secretText = "這句私密閒聊連 Admin 都不能看到";

  const envelope = await encryptChatText(secretText, teamKey);
  assert.ok(isEncryptedPayload(envelope));
  assert.ok(!envelope.includes(secretText));

  assert.equal(await decryptChatText(envelope, teamKey), secretText);
  assert.equal(await decryptChatText(envelope, wrongKey), null);
});

test("buildChatAiSummaryMarkdown includes only focus messages and excludes general private chat", () => {
  const focusMsg = buildChatMessage({
    id: "f1",
    email: "demo.alt1@example.edu",
    display_name: "王小明",
    nickname: "小明",
    kind: "focus",
    text: "週五前完成計畫書終稿",
    created_at: "2026-11-27T10:00:00.000Z",
  });
  const privateMsg = buildChatMessage({
    id: "g1",
    email: "demo.alt2@example.edu",
    display_name: "陳小華",
    nickname: "小華",
    kind: "general",
    text: "今天好累想吃宵夜",
    created_at: "2026-11-27T10:05:00.000Z",
  });
  assert.ok(focusMsg && privateMsg);

  const aiMd = buildChatAiSummaryMarkdown([focusMsg, privateMsg]);
  assert.ok(aiMd.includes("週五前完成計畫書終稿"));
  assert.ok(!aiMd.includes("今天好累想吃宵夜"));

  const backupMd = buildChatArchiveMarkdown([focusMsg, { ...privateMsg, locked: true }], "王小明");
  assert.ok(backupMd.includes("尚未解密之加密訊息"));
  assert.match(formatChatTime("2026-11-27T10:00:00.000Z"), /^\d{2}:\d{2}$/);
  assert.equal(mergeChatMessages([focusMsg], [focusMsg, privateMsg]).length, 2);
});

test("createTeamChatController encrypts outgoing messages and refuses decryption without key", async () => {
  const key = await deriveAccountBoundChatKey("unit-test-key");
  const controller = createTeamChatController();
  const outgoing = buildChatMessage({
    id: "m-enc-1",
    email: "demo.alt1@example.edu",
    display_name: "王小明",
    nickname: "小明",
    avatar_id: "dragon",
    kind: "general",
    text: "加密聊天測試內容",
  });
  assert.ok(outgoing);
  const sent = await controller.send(outgoing, key);
  assert.equal(sent.text, "加密聊天測試內容");
  assert.equal(sent.locked, false);

  const lockedSnap = await controller.loadInitial(null);
  const targetLocked = lockedSnap.messages.find((m) => m.id === "m-enc-1");
  assert.ok(targetLocked);
  assert.equal(targetLocked.locked, true);
  assert.ok(!targetLocked.text.includes("加密聊天測試內容"));
});

test("Multi-room DM & group invite grants late joiners access to prior room messages", async () => {
  const key = await deriveAccountBoundChatKey("room-history-test");
  const controller = createTeamChatController();
  const room = buildChatRoom({
    creatorEmail: "demo.alt1@example.edu",
    memberEmails: ["demo.alt2@example.edu"],
  });
  assert.equal(room.kind, "direct");
  assert.equal(canAccessRoom(room, "demo.alt3@example.edu"), false);

  await controller.saveRoom(room);
  const priorMsg = buildChatMessage({
    id: "room-prior-1",
    room_id: room.id,
    email: "demo.alt1@example.edu",
    display_name: "王小明",
    nickname: "小明",
    text: "先討論這段，等下再拉小美進來",
  });
  assert.ok(priorMsg);
  await controller.send(priorMsg, key);

  const expanded = addMemberToRoom(room, "demo.alt3@example.edu");
  assert.equal(expanded.kind, "group");
  assert.equal(canAccessRoom(expanded, "demo.alt3@example.edu"), true);
  await controller.saveRoom(expanded);

  const snap = await controller.loadInitial(key);
  const roomMsgs = filterMessagesByRoom(snap.messages, expanded.id);
  assert.ok(roomMsgs.some((m) => m.id === "room-prior-1" && m.text === "先討論這段，等下再拉小美進來"));
});

test("buildChatRoom generates identical deterministic ID for A->B and B->A DMs and merges legacy duplicates", () => {
  const roomAB = buildChatRoom({ creatorEmail: "s001@example.edu", memberEmails: ["s002@example.edu"] });
  const roomBA = buildChatRoom({ creatorEmail: "s002@example.edu", memberEmails: ["s001@example.edu"] });
  assert.equal(roomAB.id, roomBA.id);
  assert.equal(roomAB.id, "dm:s001@example.edu|s002@example.edu");

  const legacyRoomA = { ...roomAB, id: "room-legacy-a" };
  const legacyRoomB = { ...roomBA, id: "room-legacy-b" };
  const deduped = dedupeDirectRooms([legacyRoomA, legacyRoomB]);
  assert.equal(deduped.length, 1);

  const groupIds = resolveRoomGroupIds([legacyRoomA, legacyRoomB], legacyRoomA.id);
  assert.deepEqual(Array.from(groupIds).sort(), ["room-legacy-a", "room-legacy-b"]);
});

/**
 * Build a fake Supabase client that records Realtime usage for the Live chat controller.
 * @returns {{client: object, sent: Array, handlers: Array, inserted: Array}} Client and recorders.
 */
function fakeLiveChatClient() {
  const sent = []; const handlers = []; const inserted = [];
  const channel = {
    on: (type, filter, cb) => { handlers.push({ type, filter, cb }); return channel; },
    subscribe: () => channel,
    send: async (p) => { sent.push(p); },
    unsubscribe: async () => {},
  };
  const client = {
    channel: () => channel,
    from: (table) => ({
      select: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }),
      insert: async (row) => { inserted.push({ table, row }); return { error: null }; },
      upsert: async (row) => { inserted.push({ table, row }); return { error: null }; },
    }),
  };
  return { client, sent, handlers, inserted };
}

test("Live chat never sends message content over the public broadcast channel; it persists under RLS instead", async () => {
  const { client, sent, inserted } = fakeLiveChatClient();
  const controller = createTeamChatController(client);
  const unsub = controller.subscribe(null, () => {});
  await controller.send({ id: "m1", room_id: "all", sender_email: "a@x", sender_name: "A", sender_nickname: "A", kind: "general", text: "secret plan", created_at: "2026-12-01T00:00:00Z" }, null);
  await controller.saveRoom({ id: "dm-1", kind: "dm", name: "DM", members: ["a@x", "b@x"], created_by: "a@x", created_at: "2026-12-01T00:00:00Z" });
  unsub();
  assert.equal(sent.length, 0, "no broadcast payloads");
  assert.deepEqual(inserted.map((i) => i.table), ["chat_messages", "chat_rooms"]);
});

test("Live chat receives messages and rooms through RLS-filtered postgres_changes", async () => {
  const { client, handlers } = fakeLiveChatClient();
  const controller = createTeamChatController(client);
  const snapshots = [];
  const unsub = controller.subscribe(null, (s) => snapshots.push(s));
  const tables = handlers.filter((h) => h.type === "postgres_changes").map((h) => h.filter.table).sort();
  assert.deepEqual(tables, ["chat_messages", "chat_rooms"]);
  assert.equal(handlers.some((h) => h.type === "broadcast"), false);
  const msgHandler = handlers.find((h) => h.filter.table === "chat_messages");
  msgHandler.cb({ new: { id: "m9", room_id: "all", sender_email: "b@x", sender_name: "B", sender_nickname: "B", kind: "general", text: "hi", created_at: "2026-12-01T00:00:01Z" } });
  await new Promise((r) => setTimeout(r, 20));
  unsub();
  assert.ok(snapshots.at(-1).messages.some((m) => m.id === "m9"));
});

test("Live presence joins a private Realtime channel so non-members cannot listen to who is online", async () => {
  const { createSupabasePresenceController } = await import("../web/src/adapters/presenceAdapter.ts");
  const opened = [];
  const ch = { on: () => ch, subscribe: () => ch, presenceState: () => ({}), track: async () => {}, untrack: async () => {} };
  const client = { channel: (name, opts) => { opened.push({ name, opts }); return ch; }, removeChannel: () => {} };
  const presence = createSupabasePresenceController({ url: "", anonKey: "", sessionId: "s1", client });
  const stop = presence.subscribe(() => {});
  stop();
  assert.equal(opened[0].opts.config.private, true);
});
