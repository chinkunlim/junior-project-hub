# 本專案專屬規則 (PROJECT_RULES)

> 規則分兩層：`docs/standards/` 的其他文件是**所有專案通用**的規範（由專案模板提供，`agentctl update` 會更新）；
> 本檔是**只適用這個專案**的規則，由這個專案自己維護，模板更新時不會被覆蓋。每次開工都要讀。

## 1. 領域知識與術語

- **專題**：東華大學諮臨系大三專題《腦中的小怪獸製造所》，使用者為 6 位組員與指導老師。
- **角色**：`admin`（管理員）、`member`（組員）、`advisor`（指導老師，Magic Link 免密碼登入、以檢視與回饋為主）。
- **Demo Mode / Live Mode**：沒有 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` 時是 Demo Mode（資料存在瀏覽器 `localStorage`，從 `seed/project-seed.json` 初始化）；有金鑰時是 Live Mode（Supabase）。見 ADR-001。
- **階段 (phase)**、**任務 (task)**、**討論 (discussion)**、**資源 (resource)**、**引用筆記 (resource_annotations)**：對應 `web/src/domain/types.ts` 的型別。

## 2. 本專案特有的規則

- **程式碼位置**：網頁程式全在 `web/src/`，分層為 `ui`（入口/畫面）→ `adapters` → `domain` → `config`；`ui` 與 `domain` 不可直接建立 Supabase client 或讀環境變數，資料一律經 `HubRepository`（`web/src/adapters/repository.ts`）。
- **根目錄 `src/`** 只放 Node 腳本共用的 `config/`（`.env` 讀取與 logger），給 `scripts/publish_*.mjs` 使用；不要在這裡放網頁邏輯。
- **Demo 與 Live 語意一致**：新增或修改資料欄位與操作時，`web/src/domain/types.ts`、`web/src/domain/migration.ts`、Demo adapter（`demo*.ts`）、Supabase adapter（`supabase*.ts`）與新的 `supabase/migrations/NNN_*.sql` 必須一起改，並補測試。
- **資料庫結構唯一來源**：`supabase/migrations/`。只新增編號遞增的檔案，只能加欄位、加預設值、`CREATE ... IF NOT EXISTS`、`ON CONFLICT DO NOTHING`；禁止 `DROP TABLE`、清空資料或修改已上線的舊 migration。
- **`audit_logs` 只增不改**：任何程式或 SQL 都不得 UPDATE / DELETE 稽核紀錄（由 RLS + Trigger 強制）。
- **後端入口一律先驗證呼叫者**（ISSUE-008）：
  - 新增或修改 Supabase Edge Function 時，第一步呼叫 `supabase/functions/_shared/callerAuth.ts` 的 `authorizeCaller`（anon key 不算授權）；寄信收件人必須經 `filterAllowedRecipients` 限定白名單；錯誤回應不得包含內部訊息。
  - `gas/DriveBridge.gs` 必須維持「未設定 BRIDGE_TOKEN 就拒絕」與「只碰 FOLDER_ID 樹內檔案」。
  - 聊天內容不得走 Realtime broadcast；任何新的 Realtime channel 若會帶個資（email、姓名），必須是 `private: true` 並有對應 `realtime.messages` policy（ADR-003）。
- **前端只能用 anon key**：`service_role` key 只能出現在 `.env` 並由 `scripts/`（本機 CLI）或 Supabase Edge Functions 使用，絕不進 `web/`。

## 3. 和通用規範不同的例外（要寫理由）

- **核心規則 13（網頁一律 FastAPI + MCP）不適用**：本專案依 [ADR-001](../adr/001-dual-mode-ghpages-supabase.md) 採 GitHub Pages 純靜態網頁 + Supabase。理由：使用者是學生與老師，需要零伺服器維運、打開網址就能用；後端能力由 Supabase（Postgres + RLS + Edge Functions）提供。若日後要讓 AI 工具操作資料，另開 ADR 評估以 Supabase 的 HTTP API 為基礎加一層 MCP，而不是改成 FastAPI 主機。
- **核心規則 6（資料放 `DATA_DIR`）**：網頁執行期資料存在 Supabase 或瀏覽器 `localStorage`，不經 `DATA_DIR`；`DATA_DIR` 只用於本機腳本的 log 與輸出。`seed/project-seed.json` 是小型初始樣本，允許放在專案內。
- **`001_init.sql` 的 seed 資料值已匿名化（2026-12-01，使用者決定）**：只改了示範用的姓名、學號與 email，資料表結構完全不變；因為 seed 一律 `ON CONFLICT DO NOTHING`，已上線的 Supabase 不受影響。這是「不改已上線 migration」規則的唯一例外。
- **核心規則 14（一鍵安裝）**：本機開發用 `python3 scripts/agentctl.py setup --install`；正式環境的「安裝」是 GitHub Pages 部署 + 依序執行 `supabase/migrations/`（見 `docs/SUPABASE_SETUP.md`），「更新」是重新部署網頁 + 只執行新增的 migration 檔。

## 4. 禁止事項

- **repo 是公開的：不要提交任何真實個資**（組員/老師姓名、學號、email、聯絡方式）。seed、測試與 Demo 資料一律用假名單（王小明 s001@example.edu … 周小晴 s006@example.edu、黃老師 advisor@example.edu；頭像對照測試帳號 demo.alt1～6@example.edu）；真實名單只存在正式 Supabase，由 Admin 在網頁白名單維護。

- `test/noPersonalData.test.mjs` 會掃描所有 git 追蹤檔的學號與學號信箱（ISSUE-010）；測試失敗時改用假名單，**不要**為了通過而放寬 pattern。
- **不要從 2026-12-03 以前的舊 clone 推送**：公開 repo 已換成匿名化的新歷史（ADR-006），舊 clone 必須重新 `git clone`；含真實名單的舊歷史只存在私人封存 `junior-project-hub-archive` 與本機 bundle 備份。
- 不要修改已經在正式 Supabase 執行過的 migration 檔；要改結構就新增下一號。
- 不要在 `web/` 硬編碼任何 Supabase URL、金鑰或組員個資以外的真實帳密。
- 不要把 `dist/`、`graphify-out/`、`.env` 提交進 git。
