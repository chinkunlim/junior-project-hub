# ADR-001：Dual-Mode Repository Architecture (GitHub Pages + Supabase + Demo Mode)

- **狀態**：Accepted
- **日期**：2026-11-27
- **Agent**：`Antigravity`
- **任務**：`TASK-001`

## 1. 背景與問題

大三專題團隊（6 位東華大學諮臨系同學與指導老師黃老師）需要一個打開瀏覽器即可即時協作的工作區，同時確保系統程式碼與專案數據完全分離：未來更新網頁功能時，絕對不能覆蓋或重置既有任務、白名單與稽核紀錄；此外，在尚未設定 Supabase 與 Resend 金鑰前，系統仍須能開箱即用並完整驗證所有功能。

## 2. 評估過的方案

| 方案 | 優點 | 缺點 |
|---|---|---|
| A：GitHub Pages + Supabase + Demo Mode 雙模式 Repository | 前端純靜態託管零伺服器維運；PostgreSQL RLS 從底層鎖死 `audit_logs` 只增不改；無金鑰時自動使用版本化 `localStorage` Demo Mode 並載入 `seed/project-seed.json` | 需透過 `HubRepository` 介面維護 Demo 與 Live 兩套 Adapter 的語意一致性 |
| B：GitHub Pages + Firebase | Google 登入整合容易 | NoSQL 對多維度 Audit Log Diff 查詢、跨表權限矩陣與 SQL 增量遷移較繁瑣 |
| C：純 GitHub Issues / JSON 檔案寫回 Repo | 無須外部資料庫 | 強制組員與指導老師皆須操作 GitHub 帳號與 PR，且無法支援防竄改 Audit Log 與動態權限 |

## 3. 決策與理由

採用方案 A（GitHub Pages + Supabase Live Mode + Demo Mode 雙模式抽象層）：
1. 僅 `web/src/config/env.ts` 讀取 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY`；未設定時自動採用 `DemoRepository`，設定後切換為 `SupabaseRepository`。
2. 系統預設真實資料統一由 `seed/project-seed.json` 單一來源注入；Demo 模式採版本化儲存鍵（`jph_demo_data_v1`）與無痛欄位遷移（`migrateHubDataset()`），確保程式更新不覆蓋使用者數據。
3. 正式環境透過 `supabase/migrations/001_init.sql`（含 `ON CONFLICT DO NOTHING`）與增量遷移維護資料表結構，並由 PostgreSQL RLS 與 Trigger 強制鎖定 `audit_logs` 不可修改與刪除。

## 4. 影響與代價

- **正面影響**：開箱即用、離線可測試（`node --test` 直接執行 TypeScript domain/adapter 測試）、程式碼與數據 100% 解耦、無痛升級。
- **代價**：新增資料欄位時需同步更新 `web/src/domain/types.ts`、`migration.ts`、`DemoRepository`、`SupabaseRepository` 與增量 SQL migration。
- **後續注意**：不可在 `web/src/domain/` 或 `web/src/ui/` 直接讀取環境變數或硬編碼 Supabase client；所有資料存取皆須經過 `HubRepository`。
