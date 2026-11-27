/**
 * @file React hook synchronizing signed-in member view, active editing item, and heartbeat presence.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createWorkspacePresence } from "../../adapters/presenceAdapter.ts";
import { VIEW_LABELS, type PresenceMember } from "../../domain/presence.ts";
import type { MemberProfile } from "../../domain/types.ts";

/**
 * Build a stable random session identifier unique to this browser tab.
 * @returns Unique tab session key.
 */
function makeSessionId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

/**
 * Construct a presence payload object excluding timestamp for local or Realtime tracking.
 * @param sessionId Unique browser tab key.
 * @param user Signed-in member profile.
 * @param activeView Current view ID.
 * @param target Currently focused item ID and title.
 * @returns PresenceMember payload without `last_seen_at`.
 */
function buildPresencePayload(
  sessionId: string,
  user: MemberProfile,
  activeView: string,
  target: { readonly id: string | null; readonly title: string | null },
  avatarId?: string,
): Omit<PresenceMember, "last_seen_at"> {
  return {
    session_id: sessionId,
    email: user.email,
    display_name: user.display_name,
    nickname: user.nickname,
    role: user.role,
    avatar_id: avatarId,
    view: activeView,
    view_label: VIEW_LABELS[activeView] || activeView,
    editing_target_id: target.id,
    editing_target_title: target.title,
  };
}

/**
 * Track online team presence, active view module, and currently edited item with 8s heartbeats.
 * @param user Currently authenticated member profile or null.
 * @param activeView Current workspace view identifier.
 * @param sharedClient Optional authenticated SupabaseClient shared from repository.
 * @param avatarId Optional user-selected monster avatar ID.
 * @returns Active online peers list and `setEditingTarget` updater.
 */
export function usePresence(user: MemberProfile | null, activeView: string, sharedClient?: unknown, avatarId?: string) {
  const sessionId = useMemo(() => makeSessionId(), []);
  const controller = useMemo(() => createWorkspacePresence(sessionId, sharedClient), [sessionId, sharedClient]);
  const [peers, setPeers] = useState<PresenceMember[]>([]);
  const [target, setTarget] = useState<{ readonly id: string | null; readonly title: string | null }>({ id: null, title: null });

  const setEditingTarget = useCallback((id: string | null, title: string | null) => {
    setTarget((cur) => (cur.id === id && cur.title === title ? cur : { id, title }));
  }, []);

  useEffect(() => { setTarget({ id: null, title: null }); }, [activeView]);

  const hasUser = Boolean(user);
  useEffect(() => {
    if (!hasUser) return undefined;
    const unsub = controller.subscribe(setPeers);
    return () => { unsub(); controller.leave(); };
  }, [hasUser, controller]);

  useEffect(() => {
    if (!user) return undefined;
    /** Broadcast current member presence, view, and active item target. */
    const sendHeartbeat = () => { controller.update(buildPresencePayload(sessionId, user, activeView, target, avatarId)); };
    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 8_000);
    return () => { window.clearInterval(timer); };
  }, [user, activeView, target, controller, sessionId, avatarId]);

  return { peers, setEditingTarget };
}
