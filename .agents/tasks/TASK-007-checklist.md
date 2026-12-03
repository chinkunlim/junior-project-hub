# TASK-007 實機驗收清單 — Run migration 012_realtime_publication.sql on production Supabase, then verify two-browser realtime sync (ISSUE-007)

- **狀態**：`open`（2026-12-03：migration 012 已由 Claude Code 以 `supabase db push` 套用；**剩兩視窗實測**）
- **負責 Agent**：`-`（需使用者本人操作 Supabase Dashboard；Agent 只負責提醒與協助驗證）
- **建立日期**：`2026-12-01 05:59 UTC`

> ⚠️ 所有 Agent（Claude Code、Antigravity…）開工時：若本任務仍是 `open`，請先提醒使用者執行 migration 012。
> 在執行前，Live Mode 的其他組員修改不會即時出現（需切換分頁或重新整理），這是預期現象，不是新 bug。

## 1. 真機／實機驗證步驟

1. [ ] 使用者登入 Supabase Dashboard → SQL Editor → New Query，貼上並執行 `supabase/migrations/012_realtime_publication.sql`（冪等、可重複執行、不刪改資料）。
2. [ ] 在 SQL Editor 執行確認查詢：`SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' ORDER BY 1;` 應列出 11 張表：announcements, audit_logs, discussions, meeting_notes, phase_checklists, phases, resource_annotations, resources, schedule_events, task_comments, tasks（若 publication 是 FOR ALL TABLES 則查詢結果會包含所有表，也算通過）。
3. [ ] 兩個瀏覽器（或一般視窗＋無痕視窗）以兩個白名單帳號登入正式站。A 新增一個行程、修改一筆任務狀態、新增一筆 Drive 資源；B **不重新整理、不切換分頁**，約 1 秒內應看到變更。
4. [ ] A 刪除（封存）剛建立的資源，B 應即時消失。

## 2. 預期 Log 關鍵字與檢核指標

- 網頁 DevTools Console（B 視窗）預期無 `table refresh failed` 警告；不應出現 `realtime change without primary key`。
- 若 3. 沒有即時更新：先確認步驟 2 的查詢結果，再看 Console 是否有 Realtime 連線錯誤。

## 3. 實證回報格式

交接或回報時須將發現分為三欄並附上客觀證據（Snapshot Diff / 執行 Log / 截圖）：
- **已證實 (Verified)**：有實機 log 或比對輸出作證
- **推測 (Inferred)**：尚未實測的推論（嚴禁寫成已修復）
- **錯誤 (Failed)**：失敗現象與完整錯誤訊息

## 4. 不可修改之使用者決定 (Non-Negotiable Decisions)

- `supabase/migrations/` 是資料庫結構唯一來源（PROJECT_RULES §2）；不要改寫已上線的 001–011，也不要把 012 的內容併回舊檔。
- 不要以「改回整表重抓」的方式繞過 Realtime；即時合併邏輯在 `web/src/adapters/realtimeMerge.ts`（ISSUE-007）。

## 5. 跨會話逐項核對表

| 項目 | 驗證方式 | 實證證據 | 狀態 |
|---|---|---|---|
| migration 012 已在正式 Supabase 執行 | `supabase migration list --remote` | 2026-12-03：remote 001–013 全部 applied | ✅ 已證實 |
| 兩視窗即時同步（新增/修改/刪除） | 步驟 3–4 | 待附截圖 | ⬜ 待驗證 |
