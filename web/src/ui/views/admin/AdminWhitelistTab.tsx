/**
 * @file Admin Tab 1: Email Whitelist Management (supports team members & advisor Magic Link).
 */
import { useState } from "react";
import type { AllowedEmail, RoleType } from "../../../domain/types.ts";

/**
 * Render the Email Whitelist management panel backed by `allowed_emails`.
 * @param props Whitelist entries and add/update callbacks.
 * @returns Whitelist Admin tab JSX.
 */
export function AdminWhitelistTab(props: {
  readonly whitelist: readonly AllowedEmail[];
  readonly onAdd: (entry: Omit<AllowedEmail, "student_id"> & { student_id?: string }) => Promise<void>;
  readonly onUpdate: (email: string, patch: Partial<AllowedEmail>) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [nickname, setNickname] = useState("");
  const [role, setRole] = useState<RoleType>("member");
  const [responsibility, setResponsibility] = useState("");

  /**
   * Validate and submit new whitelist email entry.
   * @param e Form event.
   */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !displayName.trim()) return;
    await props.onAdd({
      email: email.trim(),
      display_name: displayName.trim(),
      nickname: nickname.trim() || displayName.trim(),
      default_role: role,
      responsibility: responsibility.trim(),
      is_active: true,
    });
    setEmail("");
    setDisplayName("");
    setNickname("");
    setResponsibility("");
  };

  return (
    <div className="card stack">
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="eyebrow">資料表：allowed_emails（支援組員帳號與 advisor 免密碼 Magic Link）</div>
          <div className="h2">組員與指導老師 Email 白名單管理</div>
        </div>
      </div>

      <form className="row" onSubmit={submit}>
        <input className="input" style={{ maxWidth: 230 }} type="email" required placeholder="學號@gms.ndhu.edu.tw 或老師信箱" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="input" style={{ maxWidth: 120 }} required placeholder="顯示姓名" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        <input className="input" style={{ maxWidth: 100 }} placeholder="問候暱稱" value={nickname} onChange={(e) => setNickname(e.target.value)} />
        <select className="select" style={{ maxWidth: 130 }} aria-label="預設角色" value={role} onChange={(e) => setRole(e.target.value as RoleType)}>
          <option value="member">Member 組員</option>
          <option value="admin">Admin 隊長</option>
          <option value="advisor">Advisor 指導老師</option>
        </select>
        <input className="input" style={{ maxWidth: 200 }} placeholder="專題分工" value={responsibility} onChange={(e) => setResponsibility(e.target.value)} />
        <button type="submit" className="btn btn-primary btn-sm">新增至白名單</button>
      </form>

      <div className="table-wrap">
        <table className="clean-table">
          <thead>
            <tr>
              <th>授權 Email</th>
              <th>姓名（暱稱）</th>
              <th>角色</th>
              <th>分工職責</th>
              <th>啟用狀態</th>
            </tr>
          </thead>
          <tbody>
            {props.whitelist.map((w) => (
              <tr key={w.email}>
                <td className="mono">{w.email}</td>
                <td>{w.display_name}（{w.nickname}）</td>
                <td>
                  <select
                    className="select"
                    style={{ width: "auto", padding: "3px 8px", fontSize: 12 }}
                    aria-label={`變更 ${w.display_name} 角色`}
                    value={w.default_role}
                    onChange={(e) => props.onUpdate(w.email, { default_role: e.target.value as RoleType })}
                  >
                    <option value="admin">admin</option>
                    <option value="member">member</option>
                    <option value="advisor">advisor</option>
                  </select>
                </td>
                <td className="small muted">{w.responsibility || "—"}</td>
                <td>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={w.is_active}
                      onChange={(e) => props.onUpdate(w.email, { is_active: e.target.checked })}
                    />
                    <span className="slider" />
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
