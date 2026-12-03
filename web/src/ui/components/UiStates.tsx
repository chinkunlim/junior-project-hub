/**
 * @file Shared Loading, Empty, Error, Toast, and Modal shell components.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon, MonsterMark } from "./Icons.tsx";

/**
 * Render non-blocking loading placeholder card.
 * @param props Loading label message.
 * @returns Loading card JSX.
 */
export function LoadingCard(props: { readonly message?: string }) {
  return (
    <div className="card stack" role="status" aria-live="polite">
      <div className="eyebrow">載入工作區資料中</div>
      <div className="h2">{props.message || "正在同步專題進度..."}</div>
      <div className="skeleton-line" style={{ width: "68%" }} />
      <div className="skeleton-line" style={{ width: "44%" }} />
    </div>
  );
}

/**
 * Render structured empty state with optional call-to-action button.
 * @param props Title, hint description, and optional action button.
 * @returns Empty state subcard JSX.
 */
export function EmptyState(props: {
  readonly title: string;
  readonly description: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
}) {
  return (
    <div className="subcard stack" style={{ textAlign: "center", padding: "28px", alignItems: "center" }}>
      <span
        style={{
          width: 52,
          height: 52,
          borderRadius: 14,
          background: "var(--accent-soft)",
          color: "var(--primary)",
          display: "grid",
          placeItems: "center",
        }}
      >
        <MonsterMark size={28} />
      </span>
      <div style={{ fontWeight: 700 }}>{props.title}</div>
      <div className="small muted">{props.description}</div>
      {props.actionLabel && props.onAction ? (
        <div className="row" style={{ justifyContent: "center" }}>
          <button type="button" className="btn btn-soft" onClick={props.onAction}>
            {props.actionLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Render recoverable error banner with optional retry button.
 * @param props Error message and optional retry callback.
 * @returns Error banner JSX or null.
 */
export function ErrorBanner(props: { readonly message: string | null; readonly onDismiss?: () => void }) {
  if (!props.message) return null;
  return (
    <div className="subcard row" style={{ borderLeft: "4px solid var(--danger)", justifyContent: "space-between" }} role="alert">
      <div className="row">
        <Icon name="alert" />
        <span className="small">{props.message}</span>
      </div>
      {props.onDismiss ? (
        <button type="button" className="btn btn-ghost btn-icon-circle" aria-label="關閉訊息" onClick={props.onDismiss}>
          <Icon name="close" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * Render transient bottom toast notification bar.
 * @param props Toast message or null when hidden.
 * @returns Toast JSX or null.
 */
export function ToastBar(props: { readonly message: string | null }) {
  if (!props.message) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      {props.message}
    </div>
  );
}

/**
 * Trap Tab focus within an open modal container and handle Escape dismissal.
 * @param open Whether modal is currently visible.
 * @param disableDismiss Optional guard disabling Escape/backdrop close.
 * @param containerRef Reference to dialog card DOM element.
 * @param onClose Close callback.
 */
function useModalAccessibility(
  open: boolean,
  disableDismiss: boolean,
  containerRef: React.RefObject<HTMLDivElement | null>,
  onClose: () => void,
): void {
  const onCloseRef = useRef(onClose);
  const disableDismissRef = useRef(disableDismiss);
  onCloseRef.current = onClose;
  disableDismissRef.current = disableDismiss;

  useEffect(() => {
    if (!open) return undefined;
    const prevFocus = document.activeElement as HTMLElement | null;
    const focusables = containerRef.current?.querySelectorAll<HTMLElement>(
      "input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex='-1'])",
    );
    focusables?.[0]?.focus();
    /**
     * Handle Escape close and Tab cycling inside open modal dialog.
     * @param e Keyboard event.
     */
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape" && !disableDismissRef.current) { e.preventDefault(); onCloseRef.current(); return; }
      if (e.key !== "Tab" || !focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); prevFocus?.focus?.(); };
  }, [open, containerRef]);
}

/**
 * Render accessible centered modal dialog container.
 * @param props Open flag, title, close callback, and modal body children.
 * Optional `disableDismiss` prevents accidental close during busy writes.
 * @returns Modal overlay JSX or null.
 */
export function ModalShell(props: {
  readonly open: boolean;
  readonly title: string;
  readonly disableDismiss?: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  // Refs: ISSUE-002 — support Escape close, backdrop click close, initial focus, and Tab focus trap.
  const cardRef = useRef<HTMLDivElement | null>(null);
  useModalAccessibility(props.open, Boolean(props.disableDismiss), cardRef, props.onClose);
  if (!props.open) return null;
  const dialog = (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={props.title}
      onClick={(e) => { if (e.target === e.currentTarget && !props.disableDismiss) props.onClose(); }}
    >
      <div className="modal-card stack" ref={cardRef}>
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div className="h2">{props.title}</div>
          <button type="button" className="btn btn-ghost btn-icon-circle" aria-label="關閉視窗" disabled={props.disableDismiss} onClick={props.onClose}>
            <Icon name="close" />
          </button>
        </div>
        {props.children}
      </div>
    </div>
  );
  return typeof document !== "undefined" ? createPortal(dialog, document.body) : dialog;
}
