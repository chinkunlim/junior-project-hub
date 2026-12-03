# ISSUE-011：Supabase Auth 關閉註冊導致尚未建立 `auth.users` 的白名單成員無法寄送 Magic Link

- **狀態**：🟢 已根治 (Resolved)
- **發現日期**：2026-12-03
- **Agent**：`Antigravity`
- **任務**：`-`

## 1. 現象

白名單成員（`public.allowed_emails` 中 `is_active = true`）首次以 Magic Link 登入時失敗，介面未顯示明確原因（原僅轉譯 `rate limit`）。

- **錯誤訊息**：`Magic Link 寄送失敗：Signups not allowed for otp`
- **重現步驟**：在 Supabase Auth 關閉「Allow new users to sign up」的情況下，使用已列入 `allowed_emails` 但尚未存在於 `auth.users` 的成員信箱發送 Magic Link。
- **影響範圍**：Live Mode 所有尚未建立 `auth.users` 帳號的白名單成員（當時 6 位成員中有 5 位尚未建立）無法透過 Magic Link 或註冊取得帳號。

## 2. 根本原因

1. `signInWithOtp` 對尚未存在於 `auth.users` 的使用者會嘗試建立新帳號；當 Supabase Auth 關閉「Allow new users to sign up」時，OTP 請求會被直接拒絕（`Signups not allowed for otp`）。
2. `001_init.sql` 的觸發器 `trg_auth_user_whitelist_sync`（`fn_sync_auth_user_to_profile`）原本即會在 `INSERT ON auth.users` 時驗證 `allowed_emails` 並阻擋非白名單信箱，因此不需要關閉 Supabase Auth 註冊功能。
3. 登入介面原僅提供「信箱密碼登入」與「免密碼 Magic Link」，缺乏白名單「註冊帳號」與「重設密碼」入口。

## 3. 修正或規避方式

1. 於 Supabase Dashboard 開啟 **Allow new users to sign up**，並於正式環境確認 `auth.users` 觸發器 `trg_auth_user_whitelist_sync` 為啟用狀態（`tgenabled = 'O'`），確保仍只允許啟用中的白名單註冊。
2. 依 [`SPEC-003`](../specs/003-whitelist-signup-and-password-reset.md) 新增白名單註冊帳號（`signup`）、重設密碼信（`reset_password`）、`PASSWORD_RECOVERY` 新密碼彈窗與已登入後修改密碼（`PasswordUpdateModal`），並於 `supabaseRepositoryCore.ts` 明確轉譯 `signups not allowed` 與 `database error saving new user` 錯誤訊息。

## 4. 防回歸

- [`test/supabaseRepository.test.js`](../../test/supabaseRepository.test.js)：`SupabaseRepository supports whitelist signup, password reset email, updatePassword, and friendly error translation`
- [`test/supabaseSqlContract.test.js`](../../test/supabaseSqlContract.test.js)：`Supabase 001_init.sql triggers enforces immutable audit_logs and whitelist sync`
