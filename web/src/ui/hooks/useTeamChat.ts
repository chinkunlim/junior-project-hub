/**
 * @file React hook managing multi-room encrypted team chat, late-joiner history, and account-bound keys.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createTeamChatController } from "../../adapters/chatAdapter.ts";
import {
  addMemberToRoom,
  buildChatMessage,
  buildChatRoom,
  canAccessRoom,
  dedupeDirectRooms,
  filterMessagesByRoom,
  resolveRoomGroupIds,
  type ChatMessage,
  type ChatMessageKind,
  type ChatRoom,
} from "../../domain/chat.ts";
import { deriveAccountBoundChatKey } from "../../domain/chatCrypto.ts";
import type { MemberProfile } from "../../domain/types.ts";

const DEFAULT_ACCOUNT_ROOM_SECRET = "monster-factory-verified-member-room";

/**
 * Read per-account chat passphrase stored locally for the signed-in member email.
 * @param email Signed-in member email.
 * @returns Stored passphrase or empty string when using account-bound default.
 */
function readAccountPassphrase(email: string): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(`jph_chat_key_${email.trim().toLowerCase()}`) || "";
}

/**
 * Persist per-account chat passphrase locally for the signed-in member email.
 * @param email Signed-in member email.
 * @param passphrase Custom team passphrase (or empty to revert to account-bound default).
 */
function writeAccountPassphrase(email: string, passphrase: string): void {
  if (typeof window === "undefined") return;
  const key = `jph_chat_key_${email.trim().toLowerCase()}`;
  if (passphrase.trim()) window.localStorage.setItem(key, passphrase.trim());
  else window.localStorage.removeItem(key);
}

/**
 * Subscribe to account-bound encrypted multi-room team chat, supporting DM, group expansion, and all-team rooms.
 * @param user Signed-in member profile or null.
 * @param avatarId Current user's custom monster avatar ID.
 * @param chatOpen Whether the floating chat panel is currently open.
 * @param sharedClient Optional authenticated SupabaseClient from repository.
 * @returns Rooms, activeRoomId, messages, unreadCount, and room/message mutation callbacks.
 */
export function useTeamChat(
  user: MemberProfile | null,
  avatarId: string | undefined,
  chatOpen: boolean,
  sharedClient?: unknown,
) {
  const controller = useMemo(() => createTeamChatController(sharedClient), [sharedClient]);
  const [allRooms, setAllRooms] = useState<ChatRoom[]>([]);
  const [allMessages, setAllMessages] = useState<ChatMessage[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>("all");
  const [unreadCount, setUnreadCount] = useState(0);
  const [customPassphrase, setCustomPassphrase] = useState("");
  const [cryptoKey, setCryptoKey] = useState<CryptoKey | null>(null);
  const [lastSeenAt, setLastSeenAt] = useState<string>(() => new Date().toISOString());
  const chatOpenRef = useRef(chatOpen);
  chatOpenRef.current = chatOpen;

  useEffect(() => {
    if (!user) {
      setCustomPassphrase("");
      setCryptoKey(null);
      setAllRooms([]);
      setAllMessages([]);
      return;
    }
    const stored = readAccountPassphrase(user.email);
    setCustomPassphrase(stored);
    if (typeof window !== "undefined") {
      const seenKey = `jph_chat_seen_${user.email.trim().toLowerCase()}`;
      setLastSeenAt(window.localStorage.getItem(seenKey) || new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString());
    }
    void deriveAccountBoundChatKey(stored || DEFAULT_ACCOUNT_ROOM_SECRET).then(setCryptoKey);
  }, [user]);

  useEffect(() => {
    if (!user || !cryptoKey) return undefined;
    /** Fetch latest rooms and messages from repository/Supabase. */
    const syncNow = () => {
      void controller.loadInitial(cryptoKey).then((snap) => {
        setAllRooms(snap.rooms);
        setAllMessages(snap.messages);
      });
    };
    syncNow();
    const unsub = controller.subscribe(cryptoKey, (snap) => {
      setAllRooms(snap.rooms);
      setAllMessages(snap.messages);
      if (chatOpenRef.current && typeof window !== "undefined") {
        const nowIso = new Date().toISOString();
        window.localStorage.setItem(`jph_chat_seen_${user.email.trim().toLowerCase()}`, nowIso);
        setLastSeenAt(nowIso);
      }
    });
    /** Refresh chat when returning to browser tab or window focus. */
    const onFocusOrVisible = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") syncNow();
    };
    if (typeof window !== "undefined") window.addEventListener("focus", onFocusOrVisible);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      unsub();
      if (typeof window !== "undefined") window.removeEventListener("focus", onFocusOrVisible);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [user, cryptoKey, controller]);

  useEffect(() => {
    if (!user || !cryptoKey || !chatOpen) return undefined;
    /** Poll latest rooms and messages while the chat drawer is open. */
    const syncOpenChat = () => {
      void controller.loadInitial(cryptoKey).then((snap) => {
        setAllRooms(snap.rooms);
        setAllMessages(snap.messages);
      });
    };
    syncOpenChat();
    const timer = typeof window !== "undefined" ? window.setInterval(syncOpenChat, 5000) : null;
    return () => {
      if (timer !== null && typeof window !== "undefined") window.clearInterval(timer);
    };
  }, [user, cryptoKey, chatOpen, controller]);

  const accessibleRooms = useMemo(() => {
    if (!user) return [];
    return allRooms.filter((r) => canAccessRoom(r, user.email));
  }, [allRooms, user]);

  const visibleRooms = useMemo(() => dedupeDirectRooms(accessibleRooms), [accessibleRooms]);

  const accessibleMessages = useMemo(() => {
    const allowedIds = new Set(accessibleRooms.map((r) => r.id));
    return allMessages.filter((m) => allowedIds.has(m.room_id || "all"));
  }, [allMessages, accessibleRooms]);

  const activeMessages = useMemo(() => {
    const groupIds = resolveRoomGroupIds(accessibleRooms, activeRoomId);
    return filterMessagesByRoom(accessibleMessages, activeRoomId, groupIds);
  }, [accessibleRooms, accessibleMessages, activeRoomId]);

  useEffect(() => {
    if (!user || !chatOpen) return;
    const nowIso = new Date().toISOString();
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`jph_chat_seen_${user.email.trim().toLowerCase()}`, nowIso);
    }
    setLastSeenAt(nowIso);
    setUnreadCount(0);
  }, [user, chatOpen, accessibleMessages.length]);

  useEffect(() => {
    if (!user || chatOpen) {
      setUnreadCount(0);
      return;
    }
    const selfEmail = user.email.trim().toLowerCase();
    const unread = accessibleMessages.filter(
      (m) => m.sender_email.toLowerCase() !== selfEmail && m.created_at > lastSeenAt,
    ).length;
    setUnreadCount(unread);
  }, [user, chatOpen, accessibleMessages, lastSeenAt]);

  const sendMessage = useCallback(async (text: string, kind: ChatMessageKind = "general") => {
    if (!user || !cryptoKey) return;
    const msg = buildChatMessage({
      room_id: activeRoomId,
      email: user.email,
      display_name: user.display_name,
      nickname: user.nickname,
      avatar_id: avatarId,
      kind,
      text,
    });
    if (!msg) return;
    await controller.send(msg, cryptoKey);
  }, [user, avatarId, activeRoomId, controller, cryptoKey]);

  const createOrOpenRoom = useCallback(async (memberEmails: readonly string[], name?: string) => {
    if (!user) return;
    const targetSet = new Set([user.email, ...memberEmails].map((e) => e.trim().toLowerCase()));
    const existing = visibleRooms.find(
      (r) => r.kind !== "all" && r.members.length === targetSet.size && r.members.every((m) => targetSet.has(m.toLowerCase())),
    );
    if (existing) {
      setActiveRoomId(existing.id);
      return;
    }
    const created = buildChatRoom({ creatorEmail: user.email, memberEmails, name });
    setAllRooms((prev) => [...prev, created]);
    setActiveRoomId(created.id);
    await controller.saveRoom(created);
  }, [user, visibleRooms, controller]);

  const addMemberToActiveRoom = useCallback(async (memberEmail: string) => {
    const target = accessibleRooms.find((r) => r.id === activeRoomId);
    if (!target || target.kind === "all") return;
    const updated = addMemberToRoom(target, memberEmail);
    setAllRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    await controller.saveRoom(updated);
  }, [accessibleRooms, activeRoomId, controller]);

  const updatePassphrase = useCallback(async (nextPassphrase: string) => {
    if (!user) return;
    writeAccountPassphrase(user.email, nextPassphrase);
    setCustomPassphrase(nextPassphrase.trim());
    const nextKey = await deriveAccountBoundChatKey(nextPassphrase.trim() || DEFAULT_ACCOUNT_ROOM_SECRET);
    setCryptoKey(nextKey);
  }, [user]);

  return {
    rooms: visibleRooms,
    activeRoomId,
    setActiveRoomId,
    messages: activeMessages,
    unreadCount,
    customPassphrase,
    updatePassphrase,
    sendMessage,
    createOrOpenRoom,
    addMemberToActiveRoom,
  };
}
