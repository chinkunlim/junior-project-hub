/**
 * @file Whitelist login gate supporting Email + Password, Advisor Magic Link, and Demo quick actors.
 */
import { useState } from "react";
import type { AllowedEmail, ProjectSettings } from "../../domain/types.ts";
import type { LoginInput } from "../../adapters/repository.ts";
import { Icon, MonsterMark } from "./Icons.tsx";
import { MonsterAvatarImg } from "./MonsterAvatarImg.tsx";
import { ErrorBanner } from "./UiStates.tsx";

/**
 * Render the Email Whitelist Login Gate before entering the workspace.
 * @param props Project metadata, mode, whitelist preview for Demo quick-switch, and login callback.
 * @returns LoginGate card JSX.
 */
export function LoginGate(props: {
  readonly settings: ProjectSettings;
  readonly mode: "demo" | "live";
  readonly whitelist: readonly AllowedEmail[];
  readonly onLogin: (input: LoginInput) => Promise<void>;
}) {
  const [email, setEmail] = useState(props.mode === "demo" ? "s001@example.edu" : "");
  const [password, setPassword] = useState("");
  const [authMethod, setAuthMethod] = useState<"password" | "magic_link">("password");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /**
   * Submit email login or Magic Link request.
   * @param event Form submission event.
   */
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await props.onLogin({
        email,
        password,
        method: props.mode === "demo" ? authMethod : authMethod,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "登入失敗");
    } finally {
      setBusy(false);
    }
  };

  /**
   * Quick-login as a Demo member or advisor.
   * @param memberEmail Target whitelisted email.
   */
  const handleQuickLogin = async (memberEmail: string) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await props.onLogin({ email: memberEmail, method: "demo_switch" });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "登入失敗");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="views" style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}>
      <div className="card login-gate">
        <div className="grid-2" style={{ gap: 0 }}>
          <div className="login-brand">
            <div className="stack">
              <div className="row" style={{ gap: 10 }}>
                <MonsterMark size={34} />
                <span className="pill-tag" style={{ background: "rgba(255,255,255,.12)", color: "#fff", width: "fit-content" }}>
                  Email Whitelist Gate · {props.mode === "live" ? "Supabase Live" : "Demo Mode"}
                </span>
              </div>
              <h1 style={{ fontSize: "26px", lineHeight: 1.25 }}>{props.settings.title}</h1>
              <p className="small" style={{ opacity: 0.82 }}>
                {props.settings.subtitle}
              </p>
            </div>
            <div className="stack" style={{ gap: 12 }}>
              <div className="row" style={{ gap: 6 }}>
                {props.whitelist.slice(0, 6).map((w) => (
                  <MonsterAvatarImg key={w.email} email={w.email} size={34} />
                ))}
              </div>
              <div className="stack small" style={{ opacity: 0.84 }}>
                <div>{props.settings.department} · 指導老師：{props.settings.advisor_name}</div>
                <div>只有授權白名單的組員與指導老師可進入工作區</div>
                <div>所有白名單成員與指導老師皆支援免密碼 Magic Link 登入</div>
                <div>端對端加密團隊聊天與防竄改 Audit Log 雙軌治理</div>
              </div>
            </div>
          </div>

          <form className="stack" style={{ padding: "36px" }} onSubmit={handleSubmit}>
            <div>
              <div className="h2">組員與指導老師登入</div>
              <div className="small muted">請輸入已授權的東華大學信箱或指導老師 Email</div>
            </div>

            <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />

            <div className="row">
              <button
                type="button"
                className={`btn btn-sm ${authMethod === "password" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setAuthMethod("password")}
              >
                信箱密碼登入
              </button>
              <button
                type="button"
                className={`btn btn-sm ${authMethod === "magic_link" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setAuthMethod("magic_link")}
              >
                免密碼 Magic Link
              </button>
            </div>

            <label className="small">
              電子信箱
              <input
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="學號@gms.ndhu.edu.tw"
                style={{ marginTop: 4 }}
              />
            </label>

            {authMethod === "password" ? (
              <label className="small">
                登入密碼
                <input
                  className="input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={props.mode === "demo" ? "Demo 模式可留空直接驗證" : "請輸入密碼"}
                  style={{ marginTop: 4 }}
                />
              </label>
            ) : (
              <div className="subcard small muted">
                系統將驗證此 Email 是否位於啟用中的白名單，並寄送免密碼登入連結（Demo 模式可直接預覽登入）。
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Icon name="check" />
              {busy ? "驗證中..." : authMethod === "magic_link" ? "發送 Magic Link 並進入" : "驗證並進入工作區"}
            </button>

            {props.mode === "demo" ? (
              <div className="subcard stack" style={{ marginTop: 6 }}>
                <div className="eyebrow">Demo Mode 快速身分登入（《腦中的小怪獸製造所》團隊）</div>
                <div className="row" style={{ gap: 8 }}>
                  {props.whitelist.filter((w) => w.is_active).map((w) => (
                    <button
                      key={w.email}
                      type="button"
                      className={`btn btn-sm ${w.default_role === "admin" ? "btn-soft" : "btn-ghost"}`}
                      onClick={() => handleQuickLogin(w.email)}
                    >
                      {w.nickname}（{w.default_role}）
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </form>
        </div>
      </div>
    </div>
  );
}
