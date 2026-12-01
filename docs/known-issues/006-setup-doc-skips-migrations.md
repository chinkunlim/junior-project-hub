# ISSUE-006：Supabase 上線教學只執行 001_init，漏掉 002–011 增量 migration；schema 與 migration 雙份維護

- **狀態**：🟢 已根治 (Resolved)
- **發現日期**：2026-12-01
- **Agent**：`claude-code`
- **任務**：`-`

## 1. 現象

docs/SUPABASE_SETUP.md 指示新安裝只跑 001_init.sql 或 schema/rls/triggers/seed 四檔，照做會缺少 002–011 加入的欄位、RLS 與 RPC，Live Mode 部分功能（樂觀鎖、聊天、引用筆記等）會失敗。

- **錯誤訊息**：沒有立即錯誤；Live Mode 呼叫 006 之後才有的 RPC（如 `acknowledge_item`、`import_publish_bundle`）或資料表（`chat_rooms`、`resource_annotations`）時，Supabase 回傳 function / relation does not exist。
- **重現步驟**：在全新 Supabase 專案只依舊版 SUPABASE_SETUP.md 執行 `001_init.sql`（或四個拆分檔），再以 Live Mode 登入並使用聊天、引用筆記或匯入發布包。
- **影響範圍**：新部署的 Live Mode 環境；已依序手動執行全部 migration 的現有環境不受影響。本次為文件靜態檢查發現，尚未有實際部署回報。

## 2. 根本原因

supabase/schema.sql、rls.sql、triggers.sql、seed.sql 是 001_init.sql 的逐字拆分副本，後續 migration 只加在 migrations/ 而沒有同步到教學與副本，形成兩個資料庫結構來源。

## 3. 修正或規避方式

刪除四個副本，supabase/migrations/ 成為唯一來源；SQL 契約測試改讀 001_init.sql（seed 段落以標頭切出）；SUPABASE_SETUP.md 改為依檔名順序執行全部 migration，更新時只跑新增編號。（相關程式碼註解加 `Refs: ISSUE-006`）

## 4. 防回歸

PROJECT_RULES §2 明定 migrations 為唯一來源；test/supabaseSqlContract.test.js 直接驗證 001_init.sql。
