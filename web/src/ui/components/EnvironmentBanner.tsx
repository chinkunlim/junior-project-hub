/**
 * @file Environment Guard Banner alerting users on Local or Demo workspaces and offering one-click redirect.
 */
import { useEffect } from "react";
import { loadWebEnv } from "../../config/env.ts";
import { resolveWorkspaceBanner } from "../../domain/environmentGuard.ts";
import { Icon } from "./Icons.tsx";

/**
 * Render the 4-state Environment Guard Banner and synchronize `document.title` prefix.
 * Hidden automatically when running in Online Live production mode.
 * @param props Active repository mode and project display title.
 * @returns Banner JSX or null when in online production mode.
 */
export function EnvironmentBanner(props: {
  readonly mode: "demo" | "live";
  readonly projectTitle: string;
}) {
  const env = loadWebEnv();
  const hostname = typeof window !== "undefined" ? window.location.hostname : "";
  const banner = resolveWorkspaceBanner({ hostname, mode: props.mode, publicUrl: env.publicUrl });

  useEffect(() => {
    document.title = `${banner.titlePrefix}${props.projectTitle} · 大三專題協作中心`;
  }, [banner.titlePrefix, props.projectTitle]);

  if (!banner.showBanner) return null;

  return (
    <div className={`env-banner ${banner.severity}`} role="status" aria-live="polite">
      <div className="row" style={{ gap: 10 }}>
        <Icon name="alert" />
        <div>
          <strong>{banner.title}</strong>
          <span className="small" style={{ marginLeft: 8 }}>{banner.detail}</span>
        </div>
      </div>
      {banner.redirectUrl ? (
        <a className="btn btn-primary btn-sm" href={banner.redirectUrl} target="_blank" rel="noreferrer">
          前往線上正式版
          <Icon name="external" />
        </a>
      ) : null}
    </div>
  );
}
