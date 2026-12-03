/**
 * @file Fixed dark NotebookLM Studio side Dock with organic curved-notch active indicator.
 */
import { useEffect, useRef, useState } from "react";
import { hasPermission } from "../../domain/permissions.ts";
import type { MemberProfile } from "../../domain/types.ts";
import { Icon, type IconName } from "./Icons.tsx";
import { MonsterAvatarImg } from "./MonsterAvatarImg.tsx";

export type ViewId =
  | "overview"
  | "tasks"
  | "schedule"
  | "meetings"
  | "resources"
  | "audit"
  | "admin"
  | "customize";

interface NavItem {
  readonly id: ViewId;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: IconName;
}

const PRIMARY_NAV: readonly NavItem[] = [
  { id: "overview", label: "專案總覽", shortLabel: "總覽", icon: "overview" },
  { id: "tasks", label: "任務與指派", shortLabel: "任務", icon: "tasks" },
  { id: "schedule", label: "行程與甘特", shortLabel: "行程", icon: "schedule" },
  { id: "meetings", label: "會議討論公告", shortLabel: "討論", icon: "meetings" },
  { id: "resources", label: "Drive 資源庫", shortLabel: "資源", icon: "resources" },
  { id: "audit", label: "操作稽核 Log", shortLabel: "稽核", icon: "audit" },
];

const IND = { f: 16, band: 54, N: 10, M: 24 };

/**
 * Sample points along a circular arc for the curved notch indicator path.
 * @param center Center coordinates [u, v].
 * @param radius Arc radius.
 * @param arc Tuple of [startDeg, endDeg, steps].
 * @returns Array of 2D coordinate points.
 */
function arcPts(center: [number, number], radius: number, arc: [number, number, number]): [number, number][] {
  const [cu, cv] = center;
  const [a0, a1, n] = arc;
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i += 1) {
    const angle = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cu + radius * Math.cos(angle), cv + radius * Math.sin(angle)]);
  }
  return out;
}

/**
 * Compute continuous curved-notch polygon points extending to depth `len`.
 * @param len Notch protrusion length.
 * @returns Array of [u, v] path points.
 */
function bandShape(len: number): [number, number][] {
  const r = IND.band / 2;
  return [
    ...arcPts([-(r + IND.f), -IND.f], IND.f, [90, 0, IND.N]),
    [-r, -IND.f],
    ...arcPts([0, -(len - r)], r, [180, 360, IND.M - 3]),
    [r, -IND.f],
    ...arcPts([r + IND.f, -IND.f], IND.f, [180, 90, IND.N]),
  ];
}

/**
 * Apply the computed notch path and translation to the indicator and SVG cutout mask.
 * @param dockEl Dock container element.
 * @param indEl Indicator wrapper element.
 * @param geom Path string and center coordinates.
 */
function applyDockPaths(
  dockEl: HTMLElement,
  indEl: HTMLElement,
  geom: { readonly dStr: string; readonly iconCx: number; readonly iconCy: number },
): void {
  const pathEl = indEl.querySelector<SVGPathElement>(".ind-path");
  const dotEl = indEl.querySelector<HTMLElement>(".ind-dot");
  const maskPathEl = dockEl.querySelector<SVGPathElement>(".ind-mask-path");
  const maskGroupEl = dockEl.querySelector<SVGGElement>(".dock-mask-g");
  for (const el of [pathEl, maskPathEl]) {
    if (!el) continue;
    el.style.d = `path("${geom.dStr}")`;
    el.setAttribute("d", geom.dStr);
  }
  if (maskGroupEl) maskGroupEl.style.transform = `translateY(${geom.iconCy}px)`;
  if (dotEl) dotEl.style.transform = `translate(${geom.iconCx - 23}px, -23px)`;
  indEl.style.transform = `translateY(${geom.iconCy}px)`;
}

/**
 * Position the SVG curved-notch pill and floating circular dot on the active Dock button.
 * @param dockEl Dock container element.
 * @param indEl Indicator wrapper element.
 */
function positionDockIndicator(dockEl: HTMLElement | null, indEl: HTMLElement | null): void {
  if (!dockEl || !indEl) return;
  const active = dockEl.querySelector<HTMLElement>(".dock-btn.on");
  if (!active || !active.offsetWidth || !dockEl.offsetWidth || getComputedStyle(dockEl).flexDirection === "row") {
    indEl.style.opacity = "0";
    indEl.style.transform = "";
    return;
  }
  indEl.style.opacity = "1";
  let x = 0;
  let y = 0;
  let el: HTMLElement | null = active;
  while (el && el !== dockEl) {
    x += el.offsetLeft;
    y += el.offsetTop;
    el = el.offsetParent as HTMLElement | null;
  }
  const iconCx = x + 23;
  const iconCy = y + active.offsetHeight / 2;
  const w = dockEl.offsetWidth;
  const pts = bandShape(w - iconCx + IND.band / 2);
  pts.push([pts[pts.length - 1][0], 4], [pts[0][0], 4]);
  const dStr = `M${pts.map(([u, v]) => `${(w + v).toFixed(1)} ${u.toFixed(1)}`).join(" L")} Z`;
  applyDockPaths(dockEl, indEl, { dStr, iconCx, iconCy });
}

/**
 * Render the NotebookLM-style persistent side Dock (collapses to bottom bar on mobile).
 * @param props Active view, user profile, dock expansion state, and navigation callbacks.
 * @returns Aside navigation element.
 */
export function DockNav(props: {
  readonly activeView: ViewId;
  readonly user: MemberProfile;
  readonly avatarId?: string;
  readonly projectShortTitle: string;
  readonly expanded: boolean;
  readonly onNavigate: (view: ViewId) => void;
  readonly onToggleExpand: () => void;
}) {
  const dockRef = useRef<HTMLElement | null>(null);
  const indRef = useRef<HTMLDivElement | null>(null);
  const prevExpandedRef = useRef(props.expanded);

  useEffect(() => {
    const dockEl = dockRef.current;
    const indEl = indRef.current;
    if (!dockEl || !indEl) return undefined;
    const expandedChanged = prevExpandedRef.current !== props.expanded;
    prevExpandedRef.current = props.expanded;
    positionDockIndicator(dockEl, indEl);
    let rafId = 0;
    if (expandedChanged) {
      const start = performance.now();
      dockEl.classList.add("live");
      indEl.classList.add("live");
      /**
       * Synchronize SVG notch path frame-by-frame during the 500ms dock width transition.
       * @param now High-resolution timestamp from requestAnimationFrame.
       */
      const tick = (now: number) => {
        positionDockIndicator(dockEl, indEl);
        if (now - start < 540) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          dockEl.classList.remove("live");
          indEl.classList.remove("live");
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }
    /** Recompute indicator on viewport or dock container resize (e.g. mobile <-> tablet switch). */
    const onResize = () => positionDockIndicator(dockEl, indEl);
    window.addEventListener("resize", onResize);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(onResize) : null;
    observer?.observe(dockEl);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      dockEl.classList.remove("live");
      indEl.classList.remove("live");
      window.removeEventListener("resize", onResize);
      observer?.disconnect();
    };
  }, [props.activeView, props.expanded]);

  const [moreOpen, setMoreOpen] = useState(false);
  const canAudit = props.user.role === "admin" && hasPermission(props.user, "audit.view_all");
  const canAdmin = hasPermission(props.user, "settings.manage") || hasPermission(props.user, "team.manage_permissions");
  const visiblePrimary = PRIMARY_NAV.filter((item) => item.id !== "audit" || canAudit);
  const mobileBarIds = new Set<ViewId>(["overview", "tasks", "schedule", "meetings"]);
  const mobileOverflowItems: NavItem[] = [
    ...visiblePrimary.filter((item) => !mobileBarIds.has(item.id)),
    ...(canAdmin ? [{ id: "admin" as const, label: "Admin 設定", shortLabel: "管理", icon: "admin" as const }] : []),
    { id: "customize", label: "設計與自訂", shortLabel: "外觀", icon: "customize" },
  ];
  const isOverflowActive = mobileOverflowItems.some((item) => item.id === props.activeView);

  return (
    <aside className="dock" ref={dockRef} aria-label="主功能導覽">
      <svg className="dock-bg-svg" aria-hidden="true">
        <defs>
          <mask id="dock-cutout-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <g className="dock-mask-g">
              <path className="ind-mask-path" fill="black" d="" />
            </g>
          </mask>
        </defs>
        <rect className="dock-bg-rect" x="0" y="0" width="100%" height="100%" mask="url(#dock-cutout-mask)" />
      </svg>
      <div className="dock-ind" ref={indRef}>
        <svg className="ind-svg" aria-hidden="true">
          <path className="ind-path" d="" />
        </svg>
        <div className="ind-dot" />
      </div>

      <div className="dock-head">
        <div className="avatar" title={props.user.display_name}>
          <MonsterAvatarImg email={props.user.email} avatarId={props.avatarId} size={34} />
        </div>
        <span className="label">{props.projectShortTitle}</span>
      </div>

      <div className="dock-track">
        {visiblePrimary.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`dock-btn${mobileBarIds.has(item.id) ? "" : " dock-desktop-only"}${props.activeView === item.id ? " on" : ""}`}
            aria-label={item.label}
            onClick={() => {
              setMoreOpen(false);
              props.onNavigate(item.id);
            }}
          >
            <Icon name={item.icon} large />
            <span className="label">{item.label}</span>
            <span className="dock-short-label" aria-hidden="true">{item.shortLabel}</span>
            <span className="tip">{item.label}</span>
          </button>
        ))}
      </div>

      <div className="dock-tools">
        {canAdmin ? (
          <button
            type="button"
            className={`dock-btn dock-desktop-only${props.activeView === "admin" ? " on" : ""}`}
            aria-label="Admin 設定"
            onClick={() => props.onNavigate("admin")}
          >
            <Icon name="admin" large />
            <span className="label">Admin 設定</span>
            <span className="dock-short-label" aria-hidden="true">管理</span>
            <span className="tip">Admin 資料庫設定</span>
          </button>
        ) : null}
        <button
          type="button"
          className={`dock-btn dock-desktop-only${props.activeView === "customize" ? " on" : ""}`}
          aria-label="設計與自訂"
          onClick={() => props.onNavigate("customize")}
        >
          <Icon name="customize" large />
          <span className="label">設計與自訂</span>
          <span className="dock-short-label" aria-hidden="true">外觀</span>
          <span className="tip">設計與自訂</span>
        </button>
        <div className="dock-mobile-more">
          <button
            type="button"
            className={`dock-btn${isOverflowActive ? " on" : ""}`}
            aria-label="更多功能選單"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
          >
            <Icon name="menu" large />
            <span className="dock-short-label" aria-hidden="true">更多</span>
          </button>
          {moreOpen ? (
            <div className="dock-mobile-menu" role="menu">
              {mobileOverflowItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  className={`dock-mobile-menu-item${props.activeView === item.id ? " on" : ""}`}
                  onClick={() => {
                    setMoreOpen(false);
                    props.onNavigate(item.id);
                  }}
                >
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="dock-btn"
          aria-label={props.expanded ? "收合側欄" : "展開側欄"}
          onClick={props.onToggleExpand}
        >
          <Icon name="sidebar" large />
          <span className="label">{props.expanded ? "收合側欄" : "展開側欄"}</span>
          <span className="tip">展開 / 收合側欄</span>
        </button>
      </div>
    </aside>
  );
}
