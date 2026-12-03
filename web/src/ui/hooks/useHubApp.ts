/**
 * @file Central React hook coordinating HubRepository state, theme tokens, live sync, deep links, and toast feedback.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createHubRepository } from "../../adapters/createRepository.ts";
import { applyRealtimeChange, canMergeRealtimeChange, pickChangedCollections, type RealtimeChange } from "../../adapters/realtimeMerge.ts";
import type { HubRepository, LoginInput } from "../../adapters/repository.ts";
import { DEFAULT_USER_PREFS } from "../../adapters/seedBuilder.ts";
import { createLogger } from "../../config/logger.ts";
import { buildCustomPaletteVars, CUSTOM_PALETTE_CSS_KEYS } from "../../domain/customPalette.ts";
import { buildGoogleFontsHref, requiredFontFamilies, resolveFontStack } from "../../domain/fonts.ts";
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
 * Point the single on-demand Google Fonts `<link>` at the families the active theme needs.
 * Refs: ISSUE-005 — a static 13-family stylesheet (1.5 MB of CSS) blocked first paint on phones.
 * @param href Google Fonts css2 stylesheet URL (empty string removes the link).
 */
function syncGoogleFontsLink(href: string): void {
  const existing = document.getElementById("google-fonts-active") as HTMLLinkElement | null;
  if (!href) { existing?.remove(); return; }
  if (existing?.href === href) return;
  const link = existing ?? Object.assign(document.createElement("link"), { id: "google-fonts-active", rel: "stylesheet" });
  link.href = href;
  if (!existing) document.head.appendChild(link);
  logger.info(`loading Google Fonts: ${href.length} chars`);
}

/**
 * Synchronize NotebookLM Studio theme attributes onto the document root element.
 * @param prefs User preferences object.
 */
function applyThemeTokens(prefs: UserPreferences): void {
  const root = document.documentElement;
  root.dataset.palette = prefs.palette;
  const effectiveMode: "light" | "dark" = prefs.mode === "auto"
    ? (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : prefs.mode;
  root.dataset.mode = effectiveMode;
  root.dataset.style = prefs.style;
  root.dataset.glass = prefs.glass ? "on" : "off";
  const fontStack = resolveFontStack(prefs.style, prefs.zh_font, prefs.en_font);
  root.style.setProperty("--font-body", fontStack);
  root.style.setProperty("--font-head", fontStack);
  const zoomMap: Record<"sm" | "md" | "lg" | "xl", string> = { sm: "0.92", md: "1", lg: "1.08", xl: "1.18" };
  root.style.setProperty("--font-zoom", zoomMap[prefs.font_scale ?? "md"] ?? "1");
  syncGoogleFontsLink(buildGoogleFontsHref(requiredFontFamilies(prefs.style, prefs.zh_font, prefs.en_font)));
  const custom = prefs.active_custom_palette_id
    ? (prefs.custom_palettes ?? []).find((p) => p.id === prefs.active_custom_palette_id)
    : undefined;
  if (custom) {
    const vars = buildCustomPaletteVars(custom.colors, effectiveMode);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  } else {
    for (const k of CUSTOM_PALETTE_CSS_KEYS) root.style.removeProperty(k);
  }
}

/**
 * Synchronize session and dataset snapshot from repository.
 * @param repo Active repository instance.
 * @returns Tuple of session and dataset (`ds` is null when Live Mode has no active session yet).
 */
async function loadWorkspaceSnapshot(repo: ReturnType<typeof createHubRepository>) {
  const sess = await repo.getSession();
  if (repo.mode === "live" && !sess) {
    applyThemeTokens(DEFAULT_USER_PREFS);
    return { sess: null, ds: null };
  }
  const ds = await repo.getDataset();
  applyThemeTokens((sess && ds.user_preferences[sess.user.email]) || DEFAULT_USER_PREFS);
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
 * Row payloads are merged immediately; other changes are batched (every changed table is kept) and refetched.
 * @param repo Repository instance with optional `subscribeChanges`.
 * @param sync Full refresh, single-table patch, and row-merge callbacks from useWorkspaceData.
 */
function useLiveSync(
  repo: ReturnType<typeof createHubRepository>,
  sync: { readonly refresh: () => Promise<void>; readonly patchDataset: (table: string) => void; readonly mergeChange: (change: RealtimeChange) => void },
) {
  const { refresh, patchDataset, mergeChange } = sync;
  useEffect(() => {
    let timer: number | null = null;
    const pending = new Set<string>();
    let needsFull = false;
    /** Flush batched tables (or one full refresh) after the debounce window. */
    const flush = () => {
      timer = null;
      if (needsFull || !repo.refreshTable) void refresh();
      else for (const t of pending) patchDataset(t);
      pending.clear(); needsFull = false;
    };
    /**
     * Handle one remote/storage change notification.
     * @param table Optional changed table name.
     * @param change Optional Realtime row payload.
     */
    const onChange = (table?: string, change?: RealtimeChange) => {
      if (change && canMergeRealtimeChange(change)) { mergeChange(change); return; }
      if (table) pending.add(table); else needsFull = true;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(flush, 400);
    };
    const unsub = repo.subscribeChanges ? repo.subscribeChanges(onChange) : () => {};
    /** Refresh snapshot when the user switches back to this browser tab. */
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (timer) window.clearTimeout(timer);
      unsub();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [repo, refresh, patchDataset, mergeChange]);
}

/**
 * Load admin-only collections (email outbox, report archive) the first time the Admin view opens in Live Mode.
 * @param deps Current view, repository, shared "already loaded" ref, and single-table patcher.
 */
function useAdminExtrasOnDemand(deps: {
  readonly activeView: ViewId;
  readonly repo: ReturnType<typeof createHubRepository>;
  readonly adminLoadedRef: { current: boolean };
  readonly patchDataset: (table: string) => void;
}) {
  const { activeView, repo, adminLoadedRef, patchDataset } = deps;
  useEffect(() => {
    if (activeView !== "admin" || adminLoadedRef.current || !repo.refreshTable) return;
    adminLoadedRef.current = true;
    logger.info("loading admin-only collections on demand");
    patchDataset("admin_extras");
  }, [activeView, repo, adminLoadedRef, patchDataset]);
}

/**
 * Own the workspace dataset: full refresh, race-safe single-table patches, Realtime row merges,
 * and on-demand loading of admin-only collections when the Admin view opens.
 * @param repo Repository instance.
 * @param setErrorMsg Error banner setter.
 * @param activeView Current view (Admin triggers admin-only data load).
 * @returns Loading flag, session, dataset and sync callbacks.
 */
function useWorkspaceData(repo: ReturnType<typeof createHubRepository>, setErrorMsg: (msg: string | null) => void, activeView: ViewId) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [dataset, setDataset] = useState<HubDataset | null>(null);
  const datasetRef = useRef<HubDataset | null>(null);
  const adminLoadedRef = useRef(false);
  useEffect(() => { datasetRef.current = dataset; }, [dataset]);

  const refresh = useCallback(async () => {
    try {
      const { sess, ds } = await loadWorkspaceSnapshot(repo);
      // Refs: admin-only tables are not in the full snapshot; reload them only once the Admin view was opened.
      const full = ds && adminLoadedRef.current && repo.refreshTable ? await repo.refreshTable("admin_extras", ds) : ds;
      setSession(sess); setDataset(full);
    } catch (err) {
      logger.error("refresh failed", err instanceof Error ? err.message : "資料載入失敗");
      setErrorMsg(err instanceof Error ? err.message : "資料載入失敗");
    } finally { setLoading(false); }
  }, [repo, setErrorMsg]);

  const patchDataset = useCallback((table: string) => {
    const base = datasetRef.current;
    if (!repo.refreshTable || !base) { void refresh(); return; }
    // Spread only the collections this refetch changed over the latest state, so overlapping refreshes never clobber each other.
    void repo.refreshTable(table, base)
      .then((next) => setDataset((latest) => (latest ? { ...latest, ...pickChangedCollections(base, next) } : next)))
      .catch((err) => { logger.warn("table refresh failed; full reload", { table, err: String(err) }); void refresh(); });
  }, [repo, refresh]);

  const mergeChange = useCallback((change: RealtimeChange) => {
    setDataset((cur) => (cur ? applyRealtimeChange(cur, change) ?? cur : cur));
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useAdminExtrasOnDemand({ activeView, repo, adminLoadedRef, patchDataset });
  return { loading, session, setSession, dataset, refresh, patchDataset, mergeChange };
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
      // A new page starts at the top (deep links with a target scroll to that element themselves).
      if (!targetId) window.scrollTo({ top: 0 });
    }
  }, []);
  useEffect(() => {
    /** Follow deep links pasted or clicked while the app is already open. */
    const onHash = () => {
      const target = parseHashTarget();
      if (!target) return;
      setActiveView(target.view);
      setFocusTarget(target.targetId || target.subTab ? target : null);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return { activeView, focusTarget, navigateTo };
}

/**
 * Build repository-write runners: `tryAction` reports success as a boolean, `runAction` ignores the result.
 * @param deps Optional per-table refresher, dataset patcher, full refresh, toast notifier, and error-banner setter.
 * @returns `tryAction` (resolves true on success, false after showing the error banner) and `runAction` (resolves void).
 */
function useActionRunners(deps: {
  readonly refreshTable: HubRepository["refreshTable"];
  readonly patchDataset: (table: string) => void;
  readonly refresh: () => Promise<void>;
  readonly notify: (msg: string) => void;
  readonly setErrorMsg: (msg: string | null) => void;
}) {
  const { refreshTable: canRefreshTable, patchDataset, refresh, notify, setErrorMsg } = deps;
  const tryAction = useCallback(async (action: () => Promise<unknown>, successToast?: string, refreshTable?: string): Promise<boolean> => {
    setErrorMsg(null);
    try { await action(); if (refreshTable && canRefreshTable) patchDataset(refreshTable); else await refresh(); if (successToast) notify(successToast); return true; }
    catch (err) { const m = err instanceof Error ? err.message : "操作失敗"; logger.warn("action failed", m); setErrorMsg(m); return false; }
  }, [notify, patchDataset, refresh, canRefreshTable, setErrorMsg]);
  const runAction = useCallback(async (action: () => Promise<unknown>, successToast?: string, refreshTable?: string): Promise<void> => {
    await tryAction(action, successToast, refreshTable);
  }, [tryAction]);
  return { tryAction, runAction };
}

/**
 * Manage workspace session, dataset loading, live sync, deep linking, and repository mutations.
 * @returns Workspace state and wrapped action runner.
 */
export function useHubApp() {
  const repo = useMemo(() => createHubRepository(), []);
  const { activeView, focusTarget, navigateTo } = useHashNavigation();
  const { errorMsg, setErrorMsg, toastMsg, notify } = useFeedbackBanner();
  const { loading, session, setSession, dataset, refresh, patchDataset, mergeChange } = useWorkspaceData(repo, setErrorMsg, activeView);
  useLiveSync(repo, { refresh, patchDataset, mergeChange });
  const { tryAction, runAction } = useActionRunners({ refreshTable: repo.refreshTable, patchDataset, refresh, notify, setErrorMsg });
  const { login, logout } = useAuthCallbacks({ repo, refresh, notify, clearSession: () => setSession(null) });
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  useEffect(() => {
    if (!repo.subscribeAuthRecovery) return undefined;
    return repo.subscribeAuthRecovery(() => setPasswordModalOpen(true));
  }, [repo]);

  const updatePassword = useCallback(async (newPassword: string) => {
    await repo.updatePassword(newPassword);
    if (typeof window !== "undefined" && window.location.hash.includes("type=recovery")) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    notify("登入密碼已更新完成");
  }, [repo, notify]);

  const activePrefs = (dataset && session && dataset.user_preferences[session.user.email]) || DEFAULT_USER_PREFS;
  return { repo, loading, session, dataset, activePrefs, activeView, setActiveView: (v: ViewId) => navigateTo(v), focusTarget, navigateTo, errorMsg, setErrorMsg, toastMsg, notify, refresh, runAction, tryAction, login, logout, passwordModalOpen, setPasswordModalOpen, updatePassword };
}
