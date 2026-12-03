# Supabase、Resend、GAS Drive Bridge 與 GitHub Pages 上線設定教學

> 本系統採用「雙模式架構（ADR-001）」：未設定金鑰前為**開箱即用的 Demo Mode**；依照下方步驟填入設定後即自動切換為 **Supabase Live Mode**，且系統程式碼與數據完全分離，未來更新網頁程式碼絕對不會覆蓋既有專案資料。

---

## 1. 建立 Supabase 專案並匯入資料庫結構（1 分鐘）

1. 前往 [Supabase](https://supabase.com) 建立免費專案（Region 建議選 `ap-northeast-1` 東京或 `ap-southeast-1` 新加坡）。
2. **建議用 CLI（已裝在專案內）**：`pnpm exec supabase login` → `pnpm exec supabase link --project-ref <ref>` → `pnpm exec supabase db push --remote`（只會執行尚未套用的 migration；正式環境 001–013 已於 2026-12-03 以此方式同步）。
   或打開左側 **SQL Editor → New Query**，依序貼入並執行：
   - **依檔名順序**執行 [`supabase/migrations/`](../supabase/migrations/) 內的所有檔案：`001_init.sql`（資料表、RLS、Trigger、預設資料）→ `002_*.sql` → … → 最新一號。
   - 已經上線的專案更新時，只要執行比上次多出來的新編號檔案即可；每個 migration 都可重複執行、不會刪除既有資料。
   - `supabase/migrations/` 是資料庫結構的**唯一來源**，不要另外維護 schema 副本。
   - ⚠️ `013_chat_presence_privacy.sql` 要**在部署新版網頁之前**執行，否則在線成員列會無法連線。
4. **關閉公開註冊**：Authentication → Sign In / Providers → 關閉「Allow new users to sign up」。成員一律由 Admin 在網頁白名單加入，並由你在 Authentication → Users 邀請或建立帳號。
3. 所有 `INSERT` 皆使用 `ON CONFLICT DO NOTHING`，重複執行不會覆蓋既有的組員設定與資料。

### 開啟指導老師（`advisor`）免密碼 Magic Link 與白名單登入
1. 至 **Authentication → Providers → Email**，確認啟用 **Email** 與 **Magic Link (OTP)**。
2. 至 **Authentication → URL Configuration**，將 GitHub Pages 網址加入 **Site URL** 與 **Redirect URLs**。
3. 在網頁「Admin 設定 → 白名單與帳號」加入指導老師 Email（角色選 `advisor`）後，老師即可直接使用免密碼 Magic Link 登入檢視甘特圖與進度。

---

## 2. 部署自動寄信與日／週報 Edge Functions（Resend）

1. 至 [Resend](https://resend.com) 申請免費 API Key。
2. 安裝 Supabase CLI 後登入並設定 Secrets：

```bash
supabase secrets set RESEND_API_KEY="re_你的金鑰" RESEND_FROM_EMAIL="noreply@yourdomain.com"
supabase functions deploy send-notification
supabase functions deploy check-due-reminders
```

3. `.github/workflows/daily-reminders.yml` 已設定每日台北時間 `09:00` 自動呼叫 `check-due-reminders`；可在 GitHub Repo **Settings → Secrets and variables → Actions** 填入 `VITE_SUPABASE_URL` 與 `SUPABASE_SERVICE_ROLE_KEY`。

---

## 3. 設定 Google Drive 檔案讀取與上傳橋接（GAS `DriveBridge.gs`）

> **之後更新橋接器程式（建議）**：clasp 已裝在專案內，`gas/.clasp.json` 記錄 Script ID。用擁有橋接器的 Google 帳號登入一次 `pnpm exec clasp login --user bridge`，並在 `.env` 設定 `GAS_DEPLOYMENT_ID`（`cd gas && pnpm exec clasp --user bridge list-deployments` 中非 `@HEAD` 那一個），之後只要執行 `pnpm run gas:deploy`：推送 `gas/` 並更新同一個部署（網址不變）。`BRIDGE_TOKEN` 存在 `~/.config/junior-project-hub/gas_bridge_token`（權限 600）。

1. 打開團隊共用 Google Drive 資料夾，複製網址列 `folders/` 後方的資料夾 ID。
2. 前往 [Google Apps Script](https://script.google.com) 新增專案，貼入 [`gas/DriveBridge.gs`](../gas/DriveBridge.gs) 全部內容。
3. 至 **專案設定 → 指令碼屬性** 新增：
   - `FOLDER_ID`：貼入 Google Drive 資料夾 ID
   - `BRIDGE_TOKEN`：**必填**，至少 16 個隨機字元（例如密碼產生器產生的字串）。沒有設定時橋接器會拒絕所有請求；同一組值填到網頁「Admin 設定 → 專案設定 → GAS Bridge Token」。
   - 預覽只允許 `FOLDER_ID` 資料夾（含子資料夾）內的檔案，其他雲端硬碟檔案一律拒絕。
4. 點擊右上角 **部署 → 新增部署作業 → 網頁應用程式**：
   - 執行身分：**我**
   - 誰可以存取：**所有人**
5. 複製部署後的 Web App URL，貼入本網站 **Admin 設定 → 專案連結與備份 → GAS Drive Bridge URL** 並儲存至資料庫即可。

---

## 4. 部署至 GitHub Pages

1. 本專案已內建 [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)。
2. 到 GitHub Repository **Settings → Pages → Build and deployment**，將 **Source** 改為 **GitHub Actions**。
3. 若暫不填 Secrets，推上 `main` 後即部署為完整可玩的 **Demo Mode**；若於 **Settings → Secrets and variables → Actions** 新增 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY`，重新執行 workflow 即切換為 **Supabase Live Mode**。

---

## 5. Antigravity 會議紀錄一鍵發佈管道

在 Antigravity 對話完成會議整理後，可執行：

```bash
node scripts/publish_meeting.mjs --input path/to/meeting.json
```

腳本會同步完成：
1. 將結構化會議紀錄歸檔為 `docs/meetings/YYYY-MM-DD-<slug>.md`。
2. 若 `.env` 已填入 `VITE_SUPABASE_URL` 與 `SUPABASE_SERVICE_ROLE_KEY`，自動寫入 `meeting_notes`、將 `action_items` 建立為 `tasks`，並留下 `audit_logs`。

---

## 6. 日後更新程式碼而不遺失資料的原則

- **前端程式更新**：直接更新 GitHub 程式碼並觸發 Pages 重新建置，Supabase PostgreSQL 內的資料不會受到任何影響。
- **資料庫結構升級**：新增 `supabase/migrations/002_*.sql`（只新增欄位或設定安全預設值，禁止 `DROP TABLE`）。
- **Demo Mode 本機資料升級**：儲存於獨立版本化鍵 `jph_demo_data_v1`，新版本啟動時自動執行非破壞性遷移，亦可隨時在 Admin 後台匯出/匯入 JSON 備份。
