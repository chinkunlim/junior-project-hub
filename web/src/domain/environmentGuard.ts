/**
 * @file Pure 4-state Environment Guard resolving workspace warning banners and browser tab prefixes.
 */

export type BannerSeverity = "warn" | "danger" | "info" | "none";

export interface WorkspaceBannerState {
  readonly showBanner: boolean;
  readonly severity: BannerSeverity;
  readonly title: string;
  readonly detail: string;
  readonly redirectUrl: string | null;
  readonly titlePrefix: string;
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "0.0.0.0", ""]);

/**
 * Determine whether the active browser hostname is a local development host.
 * @param hostname Browser `window.location.hostname` string.
 * @returns True when running locally (`127.0.0.1`, `localhost`, etc.).
 */
export function isLocalHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return LOCAL_HOSTS.has(clean);
}

/**
 * Compute the Environment Guard banner state across Local/Online x Demo/Live combinations.
 * Production (`online + live`) hides the banner completely and returns an empty title prefix.
 * @param params Hostname, active repository mode, and public GitHub Pages URL.
 * @returns Resolved WorkspaceBannerState descriptor.
 */
export function resolveWorkspaceBanner(params: {
  readonly hostname: string;
  readonly mode: "demo" | "live";
  readonly publicUrl: string;
}): WorkspaceBannerState {
  const isLocal = isLocalHostname(params.hostname);
  const targetUrl = params.publicUrl.trim() || null;

  if (isLocal && params.mode === "demo") {
    return {
      showBanner: true,
      severity: "warn",
      title: "本機離線 Demo 空間",
      detail: "此處資料僅存於本機瀏覽器 localStorage，不會同步至線上團隊版。",
      redirectUrl: targetUrl,
      titlePrefix: "[本機 Demo] ",
    };
  }
  if (isLocal && params.mode === "live") {
    return {
      showBanner: true,
      severity: "danger",
      title: "本機連線至正式雲端資料庫",
      detail: "目前為本機環境並直連 Supabase 正式資料，任何操作皆會即時影響組員。",
      redirectUrl: targetUrl,
      titlePrefix: "[本機 Live] ",
    };
  }
  if (!isLocal && params.mode === "demo") {
    return {
      showBanner: true,
      severity: "info",
      title: "Demo 展示模式",
      detail: "目前尚未串接 Supabase 雲端資料庫，資料僅暫存於目前裝置瀏覽器。",
      redirectUrl: null,
      titlePrefix: "[Demo] ",
    };
  }
  return {
    showBanner: false,
    severity: "none",
    title: "",
    detail: "",
    redirectUrl: null,
    titlePrefix: "",
  };
}
