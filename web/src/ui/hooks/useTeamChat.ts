/**
 * @file React hook managing account-bound encrypted online team chat, unread count, and passphrase unlock.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createTeamChatController } from "../../adapters/chatAdapter.ts";
import { buildChatMessage, type ChatMessage, type ChatMessageKind } from "../../domain/chat.ts";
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
 * Subscribe to account-bound encrypted team chat, track unread count, and expose send/passphrase controls.
 * @param user Signed-in member profile or null.
 * @param avatarId Current user's custom monster avatar ID.
 * @param chatOpen Whether the chat drawer is currently open.
 * @param sharedClient Optional authenticated SupabaseClient from repository.
 * @returns Messages, unread count, passphrase controls, and `sendMessage` callback.
 */
export function useTeamChat(
  user: MemberProfile | null,
  avatarId: string | undefined,
  chatOpen: boolean,
  sharedClient?: unknown,
) {
  const controller = useMemo(() => createTeamChatController(sharedClient), [sharedClient]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [customPassphrase, setCustomPassphrase] = useState("");
  const [cryptoKey, setCryptoKey] = useState<CryptoKey | null>(null);
  const lastSeenCountRef = useRef(0);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!user) {
      setCustomPassphrase("");
      setCryptoKey(null);
      setMessages([]);
      return;
    }
    const stored = readAccountPassphrase(user.email);
    setCustomPassphrase(stored);
    void deriveAccountBoundChatKey(stored || DEFAULT_ACCOUNT_ROOM_SECRET).then(setCryptoKey);
  }, [user]);

  useEffect(() => {
    if (!user || !cryptoKey) return undefined;
    initializedRef.current = false;
    void controller.loadInitial(cryptoKey).then((initial) => {
      lastSeenCountRef.current = initial.length;
      initializedRef.current = true;
      setMessages(initial);
    });
    const unsub = controller.subscribe(cryptoKey, (next) => {
      setMessages(next);
      if (!initializedRef.current) {
        lastSeenCountRef.current = next.length;
        return;
      }
      if (!chatOpen && next.length > lastSeenCountRef.current) {
        setUnreadCount(next.length - lastSeenCountRef.current);
      }
    });
    return () => unsub();
  }, [user, cryptoKey, controller, chatOpen]);

  useEffect(() => {
    if (chatOpen) {
      lastSeenCountRef.current = messages.length;
      setUnreadCount(0);
    }
  }, [chatOpen, messages.length]);

  const sendMessage = useCallback(async (text: string, kind: ChatMessageKind = "general") => {
    if (!user || !cryptoKey) return;
    const msg = buildChatMessage({
      email: user.email,
      display_name: user.display_name,
      nickname: user.nickname,
      avatar_id: avatarId,
      kind,
      text,
    });
    if (!msg) return;
    await controller.send(msg, cryptoKey);
  }, [user, avatarId, controller, cryptoKey]);

  const updatePassphrase = useCallback(async (nextPassphrase: string) => {
    if (!user) return;
    writeAccountPassphrase(user.email, nextPassphrase);
    setCustomPassphrase(nextPassphrase.trim());
    const nextKey = await deriveAccountBoundChatKey(nextPassphrase.trim() || DEFAULT_ACCOUNT_ROOM_SECRET);
    setCryptoKey(nextKey);
  }, [user]);

  return { messages, unreadCount, customPassphrase, updatePassphrase, sendMessage };
}
