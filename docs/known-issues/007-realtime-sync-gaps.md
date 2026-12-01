# ISSUE-007：Live Mode 即時同步：資料表未加入 Realtime publication、debounce 只保留最後一張表、並行刷新互相覆蓋

- **狀態**：🟢 已根治 (Resolved)
- **發現日期**：2026-12-01
- **Agent**：`claude-code`
- **任務**：`-`

## 1. 現象

其他組員新增或修改行程、會議紀錄、Drive 資源與引用筆記時不會即時出現；同時有兩張表變動時其中一張不刷新；連續操作時偶爾舊資料蓋掉剛刷新的資料，需要切換分頁才恢復。

- **錯誤訊息**：無錯誤訊息（靜默不同步）。
- **重現步驟**：兩個帳號在不同瀏覽器以 Live Mode 登入；A 新增行程或 Drive 資源，B 的畫面不會更新，直到 B 切換分頁或重新整理。若 Supabase 未在 Dashboard 手動開啟 Replication，連任務、討論也不會即時更新。
- **影響範圍**：所有 Live Mode 多人協作畫面；Demo Mode 不受影響（以 storage 事件整包重載）。本次為程式審查發現，修正後需在正式 Supabase 執行 012 migration 才生效。

## 2. 根本原因

(1) 沒有 migration 把資料表加入 supabase_realtime publication，postgres_changes 不會送出事件，且前端只訂閱 5 張表；(2) useLiveSync 的 400ms debounce 只記最後一個 table 參數；(3) patchDataset 以呼叫當下的 dataset 為基底組出完整新 dataset，兩個重疊的刷新後完成者會覆蓋先完成者；另外 fetch 寫在 setState updater 內，StrictMode 會重複發送。

## 3. 修正或規避方式

新增 012_realtime_publication.sql（冪等、FOR ALL TABLES 時略過）；訂閱 11 張表並把 row payload 傳入 realtimeMerge.applyRealtimeChange 直接合併（不再重抓整張表）；無法合併者以 Set 累積後逐表重抓；patchDataset 改用 datasetRef 並只合併 pickChangedCollections 的差異；每張表都有單表 patcher，不再 fallback 重抓 19 張表；email_outbox / weekly_reports 改為進入 Admin 才載入。（相關程式碼註解加 `Refs: ISSUE-007`）

## 4. 防回歸

test/realtimeSync.test.mjs：插入/更新/刪除排序、audit 上限、重複 INSERT、phases 回退、並行 patch 不互蓋、REALTIME_TABLES 與 migration 012 一致。
