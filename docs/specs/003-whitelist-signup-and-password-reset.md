# SPEC-003：白名單帳號註冊與密碼重設

- **狀態**：Approved
- **日期**：2026-12-03
- **相關任務 / ADR**：`-`

## 1. 目標

讓已列入 `allowed_emails` 白名單的成員與指導老師，除了既有的「信箱密碼登入」與「免密碼 Magic Link」外，也能在登入介面自行**註冊白名單帳號（設定密碼）**、**寄送重設密碼信**，並在點擊重設連結返回工作區或已登入狀態下**設定／修改密碼**；同時針對 Supabase Auth 關閉註冊（`Signups not allowed`）或非白名單拒絕等情況提供明確中文提示。

## 2. 使用情境

- **首次加入的白名單成員**：收到管理員通知已被加入白名單後，於登入頁切換到「註冊帳號」分頁輸入白名單信箱與密碼（至少 6 碼）完成註冊，之後即可使用信箱密碼登入，不必每次都依賴 Magic Link。
- **忘記密碼的成員**：於登入頁切換到「重設密碼」分頁輸入白名單信箱，點擊重設信中的連結返回網站後，系統自動彈出「設定新密碼」視窗完成密碼更新。
- **使用 Magic Link 登入後的成員**：於右上角個人選單點擊「設定 / 修改密碼」，即可為自己的帳號補設或更新密碼。

## 3. 需求

- **必須 (Must)**：
  - `LoginInput.method` 支援 `"signup"` 與 `"reset_password"`。
  - `HubRepository` 新增 `updatePassword(newPassword: string): Promise<void>`，並支援偵測 Supabase `PASSWORD_RECOVERY` 事件（含 URL hash `type=recovery`）。
  - `SupabaseRepository`：`signup` 呼叫 `auth.signUp`；`reset_password` 呼叫 `auth.resetPasswordForEmail`；`updatePassword` 呼叫 `auth.updateUser({ password })`；明確轉譯 `rate limit`、`signups not allowed`、`database error saving new user`（非白名單）錯誤訊息。
  - `DemoRepository`：於 Demo 模式驗證白名單與密碼長度（>= 6）並完整支援 `signup`、`reset_password`、`updatePassword`。
  - `LoginGate` 提供四個登入／帳號分頁：「信箱密碼登入」、「免密碼 Magic Link」、「註冊帳號」、「重設密碼」，並將「已寄送...」提示以友善資訊橫幅顯示。
  - `App` / `TopbarGreeting`：支援在 `PASSWORD_RECOVERY` 回跳時及使用者選單開啟「設定 / 修改密碼」彈窗。
- **可選 (Nice to have)**：無。
- **不做 (Out of scope)**：不開放非白名單信箱註冊（仍由 Supabase `trg_auth_user_whitelist_sync` 強制阻擋）。

## 4. 介面 / API

- `LoginInput.method`: `"demo_switch" | "password" | "magic_link" | "signup" | "reset_password"`
- `HubRepository.updatePassword(newPassword: string): Promise<void>`
- `HubRepository.subscribeAuthRecovery?(onRecovery: () => void): () => void`

## 5. 驗收標準 (Given / When / Then)

- **Scenario 1 (白名單註冊)**：Given 使用者選擇 `signup` 並輸入信箱與 >= 6 碼密碼，When 呼叫 `SupabaseRepository.login` 且 Supabase 需要信箱驗證（`session: null`），Then 呼叫 `auth.signUp` 並提示已寄送帳號驗證信；若 Supabase 直接回傳 `session`，Then 驗證白名單並回傳 `AuthSession`。
- **Scenario 2 (關閉註冊提示)**：Given Supabase Auth 關閉新用戶註冊，When 白名單成員呼叫 `magic_link` 或 `signup` 並收到 `Signups not allowed`，Then 回傳明確中文說明引導管理員開啟註冊或預先建立帳號。
- **Scenario 3 (寄送重設密碼信)**：Given 使用者選擇 `reset_password`，When 呼叫 `SupabaseRepository.login`，Then 呼叫 `auth.resetPasswordForEmail` 並提示已寄送重設密碼連結。
- **Scenario 4 (更新密碼與長度驗證)**：Given 使用者呼叫 `updatePassword`，When 密碼少於 6 碼，Then 拒絕並提示至少 6 碼；When 密碼 >= 6 碼，Then 呼叫 `auth.updateUser({ password })` 成功更新。
- **Scenario 5 (Demo 模式一致行為)**：Given 在 Demo 模式下，When 執行 `signup`、`reset_password` 或 `updatePassword`，Then 非白名單信箱被拒絕、白名單信箱可完成註冊或收到 Demo 重設提示。

## 6. 未決問題

- 無。
