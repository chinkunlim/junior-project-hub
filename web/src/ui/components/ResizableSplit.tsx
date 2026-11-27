/**
 * @file Draggable and collapsible two-column split layout (.resizable + .col-resizer + .side-fab).
 */
import { useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icons.tsx";

/**
 * Render a two-column split workspace with drag resize, double-click reset, and side collapse.
 * @param props Left panel, right inspector panel, optional initial percentage, and restore label.
 * @returns Resizable split layout JSX.
 */
export function ResizableSplit(props: {
  readonly main: ReactNode;
  readonly side: ReactNode;
  readonly initialPct?: number;
  readonly defaultCollapsed?: boolean;
  readonly collapsed?: boolean;
  readonly onCollapsedChange?: (collapsed: boolean) => void;
  readonly hideFloatingToggle?: boolean;
  readonly onWidthChange?: (pct: number) => void;
  readonly restoreLabel?: string;
}) {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [sidePct, setSidePct] = useState(props.initialPct ?? 36);
  const [internalCollapsed, setInternalCollapsed] = useState(Boolean(props.defaultCollapsed));
  const collapsed = props.collapsed ?? internalCollapsed;

  /**
   * Update split collapsed state for both controlled and uncontrolled callers.
   * @param next Next collapsed boolean.
   */
  const updateCollapsed = (next: boolean) => {
    if (props.onCollapsedChange) props.onCollapsedChange(next);
    else setInternalCollapsed(next);
  };

  /**
   * Handle pointer drag on the divider to adjust right column percentage.
   * @param downEvent Pointer down event.
   */
  const handlePointerDown = (downEvent: React.PointerEvent<HTMLDivElement>) => {
    if ((downEvent.target as HTMLElement).closest(".col-toggle")) return;
    const grid = gridRef.current;
    if (!grid) return;
    const rect = grid.getBoundingClientRect();
    const resizer = downEvent.currentTarget;
    resizer.setPointerCapture(downEvent.pointerId);

    /**
     * Compute clamped right-pane percentage on pointer move.
     * @param moveEvent Pointer move event.
     */
    const onMove = (moveEvent: PointerEvent) => {
      const pct = Math.min(52, Math.max(24, ((rect.right - moveEvent.clientX) / rect.width) * 100));
      const rounded = Number(pct.toFixed(1));
      setSidePct(rounded);
    };

    /**
     * Clean up pointer listeners and persist updated split ratio.
     */
    const onUp = () => {
      resizer.removeEventListener("pointermove", onMove);
      resizer.removeEventListener("pointerup", onUp);
      if (props.onWidthChange) props.onWidthChange(sidePct);
    };
    resizer.addEventListener("pointermove", onMove);
    resizer.addEventListener("pointerup", onUp);
  };

  return (
    <>
      {!props.hideFloatingToggle ? (
        <div className="row" style={{ justifyContent: "flex-end", marginBottom: "var(--s2)" }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label={collapsed ? "展開右側檢查面板" : "收合右側檢查面板"}
            onClick={() => updateCollapsed(!collapsed)}
          >
            {collapsed ? (
              <>
                <Icon name="chevronLeft" />
                <span>{props.restoreLabel || "展開右側檢查面板"}</span>
              </>
            ) : (
              <>
                <span>收合檢查器</span>
                <Icon name="chevronRight" />
              </>
            )}
          </button>
        </div>
      ) : null}

      <div
        ref={gridRef}
        className={`resizable${collapsed ? " side-collapsed" : ""}`}
        style={{ "--side-pct": `${sidePct}%` } as React.CSSProperties}
      >
        <div className="main-col">{props.main}</div>
        <div
          className="col-resizer"
          title="拖曳調整欄寬，雙擊還原"
          onDoubleClick={() => {
            setSidePct(36);
            if (props.onWidthChange) props.onWidthChange(36);
          }}
          onPointerDown={handlePointerDown}
        >
          <button
            type="button"
            className="col-toggle"
            aria-label="收合右側面板"
            onClick={() => updateCollapsed(true)}
          >
            <Icon name="chevronRight" />
          </button>
        </div>
        <div className="side-col">{props.side}</div>
      </div>
    </>
  );
}
