# TASK-008 實機驗收清單 — Deploy ISSUE-008 security fixes

- **狀態**：`open`（2026-12-03：migration 013 與兩個 Edge Functions 已部署並驗證 401；GAS v5 已部署驗證、公開註冊已關閉、網頁已推送；GitHub secret 已設定且排程成功；**剩 Resend 金鑰（選用）、兩帳號實測**）
- **負責 Agent**：`-`（需使用者本人操作 Supabase Dashboard / Supabase CLI / Google Apps Script；Agent 負責提醒與協助驗證）
- **建立日期**：`2026-12-01`

> ⚠️ 所有 Agent 開工時：若本任務仍是 `open`，請提醒使用者。**順序很重要**：先做 1–4，再把網頁推上 GitHub（觸發 GitHub Pages 部署）。
> 部署前，線上版仍存在 ISSUE-008 描述的權限缺口。可與 TASK-007（migration 012）一起做。

## 1. 真機／實機驗證步驟（依序）

1. [ ] **Supabase SQL Editor 執行 `supabase/migrations/013_chat_presence_privacy.sql`**（若 012 也還沒跑，先跑 012 再跑 013）。
2. [ ] **重新部署 Edge Functions**（專案根目錄）：
   `supabase functions deploy send-notification` 與 `supabase functions deploy check-due-reminders`（兩者都會一起上傳 `_shared/callerAuth.ts`）。
3. [ ] **重新部署 GAS 橋接器**：把新版 `gas/DriveBridge.gs` 貼到 Apps Script → Script Properties 設定 `BRIDGE_TOKEN`（≥16 個隨機字元）→ 部署「管理部署作業」→ 編輯 → 新版本。然後在網頁「Admin 設定 → 專案設定 → GAS Bridge Token」填入同一組值。
4. [ ] **關閉公開註冊**：Supabase → Authentication → Sign In / Providers → 關閉「Allow new users to sign up」。
5. [ ] 推送程式到 GitHub，等 GitHub Pages 部署完成。

## 2. 驗證（部署後）

- [ ] 用 anon key 直接呼叫（不登入）：`curl -X POST "$SUPABASE_URL/functions/v1/send-notification" -H "Authorization: Bearer $ANON_KEY" -d '{}'` → 應回 **401**。
- [ ] 網頁上建立指派任務 → 被指派的組員仍會收到通知信（成員 JWT 可用）。
- [ ] Admin「立即掃描到期提醒」按鈕仍可用；GitHub Actions `daily-reminders` 仍成功（service role）。
- [ ] Drive 資源庫可列出與預覽專題資料夾檔案；Token 留空時橋接器回報 `Drive Bridge disabled`。
- [ ] 兩個白名單帳號：聊天全體房間、私訊即時送達；在線成員列正常顯示。

## 3. 實證回報格式

交接或回報時須將發現分為三欄並附上客觀證據（Snapshot Diff / 執行 Log / 截圖）：
- **已證實 (Verified)**：有實機 log 或比對輸出作證
- **推測 (Inferred)**：尚未實測的推論（嚴禁寫成已修復）
- **錯誤 (Failed)**：失敗現象與完整錯誤訊息

## 4. 不可修改之使用者決定 (Non-Negotiable Decisions)

- 不要為了「讓它先能動」而移除 `authorizeCaller`、把 BRIDGE_TOKEN 改回選填、或把聊天改回 broadcast（PROJECT_RULES §2、ADR-003）。

## 5. 跨會話逐項核對表

| 項目 | 驗證方式 | 實證證據 | 狀態 |
|---|---|---|---|
| migration 013 已執行 | `supabase db push`（001 以 `migration repair` 標記為已套用，002–013 推送） | 2026-12-03：12 個 migration 全數成功，remote 001–013 applied | ✅ 已證實 |
| Edge Functions 已重新部署且 anon 呼叫回 401 | curl | 2026-12-03：兩個函式 v1 ACTIVE；無授權與 anon key 皆 HTTP 401（`invalid or anonymous session`） | ✅ 已證實 |
| GAS 新版部署＋BRIDGE_TOKEN | curl 實測（clasp 部署 v5，網址不變） | 2026-12-03：無 token／錯誤 token → Unauthorized；正確 token 列出 42 個檔案、預覽資料夾內 PDF 成功 | ✅ 已證實 |
| 公開註冊已關閉 | 使用者回報 | 2026-12-03：使用者已在 Dashboard 關閉 | ✅ 使用者確認 |
| Resend 寄信金鑰（RESEND_API_KEY / RESEND_FROM_EMAIL） | `supabase secrets list` | 2026-12-03：目前沒有任何 secrets，信件只會進 email_outbox（queued） | ⬜ 待使用者提供 |
| GitHub secret SUPABASE_SERVICE_ROLE_KEY | `gh workflow run daily-reminders.yml` | 2026-12-03：使用者設定 secret；修正 ISSUE-009 後執行成功，回傳 `{"ok":true,"count":0}` | ✅ 已證實 |
| 聊天／在線成員正常 | 兩帳號實測 | 待附 | ⬜ |
