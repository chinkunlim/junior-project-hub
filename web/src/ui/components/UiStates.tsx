/**
 * @file Shared Loading, Empty, Error, Toast, and Modal shell components.
 */
import type { ReactNode } from "react";
import { Icon } from "./Icons.tsx";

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
    <div className="subcard stack" style={{ textAlign: "center", padding: "28px" }}>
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
        <button type="button" className="btn btn-ghost btn-sm" onClick={props.onDismiss}>
          關閉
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
 * Render accessible centered modal dialog container.
 * @param props Open flag, title, close callback, and modal body children.
 * @returns Modal overlay JSX or null.
 */
export function ModalShell(props: {
  readonly open: boolean;
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  if (!props.open) return null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={props.title}>
      <div className="modal-card stack">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div className="h2">{props.title}</div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={props.onClose}>
            關閉
          </button>
        </div>
        {props.children}
      </div>
    </div>
  );
}
