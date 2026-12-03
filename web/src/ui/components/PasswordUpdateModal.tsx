/**
 * @file Accessible modal dialog allowing signed-in or password-recovery users to set a new password.
 */
import { useState } from "react";
import { ErrorBanner, ModalShell } from "./UiStates.tsx";

/**
 * Render password setup / update modal form with confirmation validation.
 * @param props Open flag, close callback, and async password update handler.
 * @returns Modal dialog JSX.
 */
export function PasswordUpdateModal(props: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onSubmit: (newPassword: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /**
   * Validate matching passwords and submit update request.
   * @param event Form submit event.
   */
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    if (password.length < 6) {
      setErrorMsg("密碼長度至少需 6 個字元。");
      return;
    }
    if (password !== confirm) {
      setErrorMsg("兩次輸入的密碼不一致。");
      return;
    }
    setBusy(true);
    try {
      await props.onSubmit(password);
      setPassword("");
      setConfirm("");
      props.onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "密碼更新失敗");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell open={props.open} title="設定 / 更新登入密碼" disableDismiss={busy} onClose={props.onClose}>
      <form className="stack" onSubmit={handleSubmit}>
        <div className="small muted">
          設定密碼後，下次可使用「信箱密碼登入」直接進入工作區，不必每次都重新寄送 Magic Link。
        </div>
        <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        <label className="small">
          新密碼（至少 6 個字元）
          <input
            className="input"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="請輸入新密碼"
            style={{ marginTop: 4 }}
          />
        </label>
        <label className="small">
          確認新密碼
          <input
            className="input"
            type="password"
            required
            minLength={6}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="請再次輸入新密碼"
            style={{ marginTop: 4 }}
          />
        </label>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={props.onClose}>取消</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {busy ? "更新中..." : "儲存新密碼"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
