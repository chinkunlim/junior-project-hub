/**
 * @file Dual-mode real-time presence adapter (cross-tab localStorage in Demo Mode, Realtime Presence in Live Mode).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loadWebEnv } from "../config/env.ts";
import { createLogger } from "../config/logger.ts";
import { pruneStalePresence, type PresenceMember } from "../domain/presence.ts";
import type { StorageLike } from "./repository.ts";

const logger = createLogger("adapters/presenceAdapter");
const PRESENCE_KEY = "jph_presence_v1";

export interface PresenceController {
  readonly update: (member: Omit<PresenceMember, "last_seen_at">) => void;
  readonly subscribe: (listener: (peers: PresenceMember[]) => void) => () => void;
  readonly leave: () => void;
}

/**
 * Resolve browser localStorage or an in-memory map in headless test environments.
 * @param override Optional StorageLike test double.
 * @returns StorageLike instance.
 */
function resolvePresenceStorage(override?: StorageLike): StorageLike {
  if (override) return override;
  if (typeof localStorage !== "undefined") return localStorage;
  const mem = new Map<string, string>();
  return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };
}

/**
 * Read and parse session map from storage safely.
 * @param storage Active StorageLike instance.
 * @returns Record keyed by `session_id`.
 */
function readPresenceMap(storage: StorageLike): Record<string, PresenceMember> {
  const raw = storage.getItem(PRESENCE_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, PresenceMember>;
  } catch {
    return {};
  }
}

/**
 * Remove stale session keys older than TTL and return both clean map and deduplicated active peers.
 * @param map Stored session map.
 * @param nowMs Current epoch milliseconds.
 * @returns Pruned map and deduplicated active peer list.
 */
function cleanPresenceMap(map: Record<string, PresenceMember>, nowMs: number) {
  const cleaned: Record<string, PresenceMember> = {};
  for (const [k, v] of Object.entries(map)) {
    if (nowMs - v.last_seen_at <= 30_000) cleaned[k] = v;
  }
  return { cleaned, peers: pruneStalePresence(Object.values(cleaned), nowMs, 30_000) };
}

/**
 * Create local cross-tab PresenceController backed by versioned localStorage and storage events.
 * @param options Unique tab sessionId and optional StorageLike instance for offline tests.
 * @returns PresenceController instance.
 */
export function createLocalPresenceController(options: {
  readonly sessionId: string;
  readonly storage?: StorageLike;
}): PresenceController {
  const storage = resolvePresenceStorage(options.storage);
  const listeners = new Set<(peers: PresenceMember[]) => void>();

  /** Broadcast active pruned peers to all local subscribers. */
  const emit = () => {
    const { cleaned, peers } = cleanPresenceMap(readPresenceMap(storage), Date.now());
    storage.setItem(PRESENCE_KEY, JSON.stringify(cleaned));
    for (const cb of listeners) cb(peers);
  };

  /**
   * Persist updated presence heartbeat for this tab and notify listeners.
   * @param member Presence payload excluding `last_seen_at`.
   */
  const update = (member: Omit<PresenceMember, "last_seen_at">) => {
    const map = readPresenceMap(storage);
    map[options.sessionId] = { ...member, last_seen_at: Date.now() };
    storage.setItem(PRESENCE_KEY, JSON.stringify(map));
    emit();
  };

  /** Remove this tab's presence record on unmount or unload. */
  const leave = () => {
    const map = readPresenceMap(storage);
    delete map[options.sessionId];
    storage.setItem(PRESENCE_KEY, JSON.stringify(map));
    emit();
  };

  /**
   * Register a subscriber for peer presence changes across browser tabs.
   * @param listener Callback receiving active deduplicated peers.
   * @returns Cleanup function removing listener and window timers.
   */
  const subscribe = (listener: (peers: PresenceMember[]) => void) => {
    listeners.add(listener);
    if (typeof window === "undefined") return () => { listeners.delete(listener); };
    /**
     * Refresh active peer list when another tab writes presence heartbeats.
     * @param e Browser storage event.
     */
    const onStorage = (e: StorageEvent) => { if (e.key === PRESENCE_KEY) emit(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("beforeunload", leave);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("beforeunload", leave);
    };
  };

  return { update, subscribe, leave };
}

/**
 * Flatten Supabase Realtime `presenceState()` payload into deduplicated PresenceMember array.
 * @param state Raw Realtime presence state record.
 * @returns Deduplicated PresenceMember list.
 */
function flattenRealtimeState(state: Record<string, unknown[]>): PresenceMember[] {
  const flat: PresenceMember[] = [];
  for (const list of Object.values(state)) {
    for (const item of list) flat.push(item as PresenceMember);
  }
  return pruneStalePresence(flat, Date.now(), 60_000);
}

/**
 * Create Supabase Live Mode Realtime Presence controller synced across all online browsers.
 * @param options Supabase URL, anon key, and unique tab sessionId.
 * Supports optional shared SupabaseClient in options.
 * @returns PresenceController instance.
 */
export function createSupabasePresenceController(options: {
  readonly url: string;
  readonly anonKey: string;
  readonly sessionId: string;
  readonly client?: SupabaseClient;
}): PresenceController {
  // Refs: ISSUE-001 — reuse authenticated repository SupabaseClient when provided.
  const client = options.client ?? createClient(options.url, options.anonKey);
  let channel: ReturnType<SupabaseClient["channel"]> | null = null;
  let latest: PresenceMember | null = null;
  let subscribed = false;

  /**
   * Track or update the current member's view and editing target on the Realtime channel.
   * @param member Presence payload excluding `last_seen_at`.
   */
  const update = (member: Omit<PresenceMember, "last_seen_at">) => {
    latest = { ...member, last_seen_at: Date.now() };
    if (subscribed && channel) void channel.track(latest);
  };

  /** Untrack and remove the Realtime Presence channel on leave. */
  const leave = () => {
    subscribed = false;
    const active = channel;
    channel = null;
    if (active) {
      void active.untrack();
      void client.removeChannel(active);
    }
  };

  /**
   * Subscribe to Realtime Presence sync events and start tracking once joined.
   * @param listener Callback receiving updated active team members.
   * @returns Cleanup function removing channel subscription.
   */
  const subscribe = (listener: (peers: PresenceMember[]) => void) => {
    leave();
    // Private channel: Realtime Authorization (migration 013, realtime.messages RLS) admits only whitelisted members.
    const ch = client.channel("jph-online-presence", { config: { private: true, presence: { key: options.sessionId } } });
    channel = ch;
    ch.on("presence", { event: "sync" }, () => {
      listener(flattenRealtimeState(ch.presenceState() as Record<string, unknown[]>));
    });
    const state = (ch as unknown as { state?: string }).state;
    if (state !== "joined" && state !== "joining") {
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED" && channel === ch) {
          subscribed = true;
          if (latest) void ch.track(latest);
        }
      });
    } else {
      subscribed = state === "joined";
    }
    logger.info("Supabase Realtime presence subscribed");
    return () => { leave(); };
  };

  return { update, subscribe, leave };
}

/**
 * Instantiate the active environment's PresenceController (Supabase Live vs Demo localStorage).
 * @param sessionId Unique browser tab identifier.
 * @param sharedClient Optional authenticated SupabaseClient shared from repository.
 * @returns Configured PresenceController.
 */
export function createWorkspacePresence(sessionId: string, sharedClient?: unknown): PresenceController {
  const env = loadWebEnv();
  if (env.mode === "live") {
    return createSupabasePresenceController({ url: env.supabaseUrl, anonKey: env.supabaseAnonKey, sessionId, client: sharedClient as SupabaseClient | undefined });
  }
  return createLocalPresenceController({ sessionId });
}
