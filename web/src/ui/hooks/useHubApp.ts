/**
 * @file Central React hook coordinating HubRepository state, theme tokens, live sync, deep links, and toast feedback.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createHubRepository } from "../../adapters/createRepository.ts";
import type { LoginInput } from "../../adapters/repository.ts";
import { DEFAULT_USER_PREFS } from "../../adapters/seedBuilder.ts";
import { createLogger } from "../../config/logger.ts";
import type { AuthSession, HubDataset, UserPreferences } from "../../domain/types.ts";
import type { ViewId } from "../components/DockNav.tsx";

const logger = createLogger("ui/useHubApp");

export interface FocusTarget {
  readonly view: ViewId;
  readonly targetId?: string;
  readonly subTab?: string;
}

/**
 * Parse initial deep-link focus target from `window.location.hash` if present.
 * @returns Initial FocusTarget or null.
 */
function parseHashTarget(): FocusTarget | null {
  if (typeof window === "undefined" || !window.location.hash.startsWith("#view=")) return null;
  const p = new URLSearchParams(window.location.hash.slice(1));
  const view = (p.get("view") as ViewId) || "overview";
  return { view, targetId: p.get("id") || undefined, subTab: p.get("tab") || undefined };
}

/**
 * Synchronize NotebookLM Studio theme attributes onto the document root element.
 * @param prefs User preferences object.
 */
function applyThemeTokens(prefs: UserPreferences): void {
  const root = document.documentElement;
  root.dataset.palette = prefs.palette;
  if (prefs.mode === "auto") {
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.mode = prefersDark ? "dark" : "light";
  } else {
    root.dataset.mode = prefs.mode;
  }
  root.dataset.style = prefs.style;
  root.dataset.glass = prefs.glass ? "on" : "off";
}

/**
 * Synchronize session and dataset snapshot from repository.
 * @param repo Active repository instance.
 * @returns Tuple of session and dataset.
 */
async function loadWorkspaceSnapshot(repo: ReturnType<typeof createHubRepository>) {
  const [sess, ds] = await Promise.all([repo.getSession(), repo.getDataset()]);
  const email = sess?.user.email ?? "s001@example.edu";
  applyThemeTokens(ds.user_preferences[email] ?? DEFAULT_USER_PREFS);
  return { sess, ds };
}

/**
 * Manage transient toast notifications and recoverable error banners.
 * @returns Error and toast state with helper callbacks.
 */
function useFeedbackBanner() {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3000);
  }, []);
  return { errorMsg, setErrorMsg, toastMsg, notify };
}

/**
 * Build auth login and logout callbacks bound to repository and refresh cycle.
 * @param params Repository, refresh, notify, and session setter.
 * @returns Login and logout callbacks.
 */
function useAuthCallbacks(params: {
  readonly repo: ReturnType<typeof createHubRepository>;
  readonly refresh: () => Promise<void>;
  readonly notify: (msg: string) => void;
  readonly clearSession: () => void;
}) {
  const login = useCallback(async (input: LoginInput) => {
    await params.repo.login(input);
    await params.refresh();
    params.notify("歡迎進入《腦中的小怪獸製造所》協作中心");
  }, [params]);
  const logout = useCallback(async () => {
    await params.repo.logout();
    params.clearSession();
  }, [params]);
  return { login, logout };
}

/**
 * Subscribe to cross-tab / Supabase Realtime updates and tab-focus refresh without manual reload.
 * @param repo Repository instance with optional `subscribeChanges`.
 * @param refresh Refresh callback invoked when remote or cross-tab data changes.
 */
function useLiveSync(repo: ReturnType<typeof createHubRepository>, refresh: () => Promise<void>) {
  useEffect(() => {
    let timer: number | null = null;
    /** Debounce remote realtime/storage callbacks to avoid redundant fetches. */
    const schedule = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => { void refresh(); }, 400);
    };
    const unsub = repo.subscribeChanges ? repo.subscribeChanges(schedule) : () => {};
    /** Refresh snapshot when the user switches back to this browser tab. */
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (timer) window.clearTimeout(timer);
      unsub();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [repo, refresh]);
}

/**
 * Manage view tab state and deep-link URL hash synchronization.
 * @returns Active view, deep-link target, and `navigateTo` helper.
 */
function useHashNavigation() {
  const initialFocus = useMemo(() => parseHashTarget(), []);
  const [activeView, setActiveView] = useState<ViewId>(initialFocus?.view ?? "overview");
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(initialFocus);
  const navigateTo = useCallback((view: ViewId, targetId?: string, subTab?: string) => {
    setActiveView(view);
    setFocusTarget(targetId || subTab ? { view, targetId, subTab } : null);
    if (typeof window !== "undefined") {
      const p = new URLSearchParams({ view });
      if (targetId) p.set("id", targetId);
      if (subTab) p.set("tab", subTab);
      window.history.replaceState(null, "", `#${p.toString()}`);
    }
  }, []);
  return { activeView, focusTarget, navigateTo };
}

/**
 * Manage workspace session, dataset loading, live sync, deep linking, and repository mutations.
 * @returns Workspace state and wrapped action runner.
 */
export function useHubApp() {
  const repo = useMemo(() => createHubRepository(), []);
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [dataset, setDataset] = useState<HubDataset | null>(null);
  const { activeView, focusTarget, navigateTo } = useHashNavigation();
  const { errorMsg, setErrorMsg, toastMsg, notify } = useFeedbackBanner();

  const refresh = useCallback(async () => {
    try {
      const { sess, ds } = await loadWorkspaceSnapshot(repo);
      setSession(sess); setDataset(ds);
    } catch (err) {
      logger.error("refresh failed", err instanceof Error ? err.message : "資料載入失敗");
      setErrorMsg(err instanceof Error ? err.message : "資料載入失敗");
    } finally { setLoading(false); }
  }, [repo, setErrorMsg]);

  useEffect(() => { void refresh(); }, [refresh]);
  useLiveSync(repo, refresh);

  const runAction = useCallback(async (action: () => Promise<unknown>, successToast?: string) => {
    setErrorMsg(null);
    try {
      await action(); await refresh();
      if (successToast) notify(successToast);
    } catch (err) {
      logger.warn("action failed", err instanceof Error ? err.message : "操作失敗");
      setErrorMsg(err instanceof Error ? err.message : "操作失敗");
    }
  }, [notify, refresh, setErrorMsg]);

  const { login, logout } = useAuthCallbacks({ repo, refresh, notify, clearSession: () => setSession(null) });
  const activePrefs = dataset ? dataset.user_preferences[session?.user.email ?? "s001@example.edu"] ?? DEFAULT_USER_PREFS : DEFAULT_USER_PREFS;
  return { repo, loading, session, dataset, activePrefs, activeView, setActiveView: (v: ViewId) => navigateTo(v), focusTarget, navigateTo, errorMsg, setErrorMsg, toastMsg, notify, refresh, runAction, login, logout };
}
