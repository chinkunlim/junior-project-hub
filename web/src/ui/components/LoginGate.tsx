/**
 * @file Whitelist login gate supporting Email + Password, Advisor Magic Link, and Demo quick actors.
 */
import { useState } from "react";
import type { AllowedEmail, ProjectSettings } from "../../domain/types.ts";
import type { LoginInput } from "../../adapters/repository.ts";
import { Icon, MonsterMark } from "./Icons.tsx";
import { MonsterAvatarImg } from "./MonsterAvatarImg.tsx";
import { ErrorBanner } from "./UiStates.tsx";

type AuthTab = "password" | "magic_link" | "signup" | "reset_password";

const AUTH_TABS: ReadonlyArray<{ readonly id: AuthTab; readonly label: string }> = [
  { id: "password", label: "信箱密碼登入" },
  { id: "magic_link", label: "免密碼 Magic Link" },
  { id: "signup", label: "註冊帳號" },
  { id: "reset_password", label: "重設密碼" },
];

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
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authMethod, setAuthMethod] = useState<AuthTab>("password");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /**
   * Switch active authentication tab and clear previous status banners.
   * @param nextTab Target authentication tab.
   */
  const selectTab = (nextTab: AuthTab) => {
    setAuthMethod(nextTab);
    setErrorMsg(null);
    setNoticeMsg(null);
  };

  /**
   * Submit email login, Magic Link, whitelist signup, or password reset request.
   * @param event Form submission event.
   */
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);
    if (authMethod === "signup") {
      if (password.length < 6) { setErrorMsg("密碼長度至少需 6 個字元。"); return; }
      if (password !== confirmPassword) { setErrorMsg("兩次輸入的密碼不一致。"); return; }
    }
    setBusy(true);
    try {
      await props.onLogin({
        email,
        password: authMethod === "password" || authMethod === "signup" ? password : "",
        method: authMethod,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "登入失敗";
      if (msg.startsWith("已寄送") || msg.startsWith("Demo 模式預覽")) {
        setNoticeMsg(msg);
      } else {
        setErrorMsg(msg);
      }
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
            {noticeMsg ? (
              <div className="subcard small" role="status" style={{ borderLeft: "3px solid var(--accent)" }}>
                {noticeMsg}
              </div>
            ) : null}

            <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
              {AUTH_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`btn btn-sm ${authMethod === t.id ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => selectTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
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

            {authMethod === "password" || authMethod === "signup" ? (
              <label className="small">
                {authMethod === "signup" ? "設定登入密碼（至少 6 個字元）" : "登入密碼"}
                <input
                  className="input"
                  type="password"
                  required={authMethod === "signup"}
                  minLength={authMethod === "signup" ? 6 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={props.mode === "demo" && authMethod === "password" ? "Demo 模式可留空直接驗證" : "請輸入密碼"}
                  style={{ marginTop: 4 }}
                />
              </label>
            ) : null}

            {authMethod === "signup" ? (
              <label className="small">
                確認登入密碼
                <input
                  className="input"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="請再次輸入密碼"
                  style={{ marginTop: 4 }}
                />
              </label>
            ) : null}

            {authMethod === "magic_link" ? (
              <div className="subcard small muted">
                系統將驗證此 Email 是否位於啟用中的白名單，並寄送免密碼登入連結（同瀏覽器可維持登入；Demo 模式可直接預覽登入）。
              </div>
            ) : null}

            {authMethod === "signup" ? (
              <div className="subcard small muted">
                僅限已由管理員加入白名單的組員或指導老師註冊；完成後即可用信箱密碼直接登入。
              </div>
            ) : null}

            {authMethod === "reset_password" ? (
              <div className="subcard small muted">
                系統將寄送重設密碼連結至您的白名單信箱，點擊連結返回工作區後即可設定新密碼。
              </div>
            ) : null}

            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Icon name="check" />
              {busy
                ? "處理中..."
                : authMethod === "magic_link"
                  ? "發送 Magic Link 並進入"
                  : authMethod === "signup"
                    ? "註冊白名單帳號"
                    : authMethod === "reset_password"
                      ? "寄送重設密碼信"
                      : "驗證並進入工作區"}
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
