# TASK-008 實機驗收清單 — Deploy ISSUE-008 security fixes

- **狀態**：`open`（程式已修正並通過測試，**尚未部署**，2026-12-01）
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
| migration 013 已執行 | SQL Editor 結果 | 待附截圖 | ⬜ 待使用者執行 |
| Edge Functions 已重新部署且 anon 呼叫回 401 | curl | 待附輸出 | ⬜ |
| GAS 新版部署＋BRIDGE_TOKEN | Drive 資源庫可用 | 待附截圖 | ⬜ |
| 公開註冊已關閉 | Dashboard 截圖 | 待附 | ⬜ |
| 聊天／在線成員正常 | 兩帳號實測 | 待附 | ⬜ |
