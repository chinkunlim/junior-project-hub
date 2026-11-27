/**
 * @file Reusable confirmation dialog for dangerous or archival actions across all workspace views.
 */
import { Icon } from "./Icons.tsx";
import { ModalShell } from "./UiStates.tsx";

/**
 * Render a modal confirmation prompt warning the user before dangerous or archival operations.
 * @param props Open state, titles/messages, tone, and confirm/cancel callbacks.
 * @returns ConfirmDialog modal JSX or null when closed.
 */
export function ConfirmDialog(props: {
  readonly open: boolean;
  readonly title: string;
  readonly message: string;
  readonly detailNote?: string;
  readonly confirmLabel?: string;
  readonly danger?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  return (
    <ModalShell open={props.open} title={props.title} onClose={props.onCancel}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 10, alignItems: "flex-start" }}>
          <span className="pill-tag danger" aria-hidden="true">
            <Icon name="alert" />
          </span>
          <div className="stack" style={{ gap: 6, flex: 1 }}>
            <div style={{ fontWeight: 600 }}>{props.message}</div>
            {props.detailNote ? <div className="small muted">{props.detailNote}</div> : null}
          </div>
        </div>
        <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={props.onCancel}>
            取消
          </button>
          <button
            type="button"
            className={`btn btn-sm ${props.danger === false ? "btn-primary" : "btn-danger"}`}
            onClick={props.onConfirm}
          >
            {props.confirmLabel || "確認執行"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
