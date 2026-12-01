# SPEC-001：大三專案協作中心（Junior Project Hub）系統設計規格

- **狀態**：Approved (Ready for Implementation)
- **日期**：2026-11-27
- **相關任務 / ADR**：待建立

---

## 1. 目標、非目標與反目標

### 1.1 目標（Goals）
- 為大三團隊專案打造一個 **Notion 風格的專案協作中控台**，部署於 **GitHub Pages**，讓所有組員打開網址登入即可直接使用，無需具備 Git 或開發環境操作能力。
- 集中管理專案核心協作流程：
  - **總覽與圖表分析**：一眼掌握完成率、逾期狀況、組員工作量、活躍度、下一個里程碑與**下一次指導老師 Meeting 倒數**。
  - **To-do 任務與指派**：支援 Kanban 看板與 Table 列表雙檢視、多人指派、狀態流轉、優先級、截止日、子任務與關聯 Google Drive 文件。
  - **行程、里程碑與老師 Meeting**：整合站內月曆／時間軸、團隊 Google Calendar 內嵌與一鍵加入、會前準備清單（Checklist）、議程與指導老師回饋追蹤。
  - **會議紀錄**：區分「組內會議」與「老師 Meeting」，支援將待辦事項（Action Items）一鍵轉成 To-do。
  - **公告與 Email 通知**：置頂重要公告、任務指派、老師 Meeting 前夕及任務到期／逾期時自動觸發 Email 通知（站內並保留寄送預覽與 Outbox 紀錄）。
  - **資源與 Google Drive 檔案區**：Google Drive 當作檔案倉庫，網頁作為分類入口與內嵌預覽介面，檔案無須搬遷即可協作。
  - **不可竄改的操作稽核日誌（Audit Log）**：組員的每一項操作皆自動留下含操作前後對照（Before → After）的軌跡，供管理者篩選、稽核與匯出。
  - **動態帳號與權限管理頁面**：由管理者維護 Email 白名單與細項權限開關矩陣，權限不寫死於程式碼中。
- 兼顧 **電腦、平板、手機** 三端響應式瀏覽，並採用語意化 `div` 與 CSS Design Tokens 設計，方便人工檢查與微調排版。
- 在尚未填入 Supabase / Resend 金鑰前，透過 **Demo Mode** 即可完整體驗與測試全部功能；所有 Supabase 建表 SQL、權限規則與 Edge Functions 一次備齊，之後填入設定即可無縫上線。

### 1.2 非目標（Non-goals）
- 不實作自研的線上多人即時共編文字/簡報編輯器（文件編輯維持在 Google Docs / Slides / Sheets 原生進行）。
- 不實作 Google Drive 全權限 OAuth 檔案上傳與同步寫入 API（避免未審查 OAuth 警告與 Token 每 7 天失效問題）。
- 不整合 LINE 官方帳號或 LINE Notify 自動推播（通知統一走 Email 與站內通知）。

### 1.3 反目標（Anti-goals）
- 未經白名單授權的外人能看到任何專案任務、公告、會議紀錄或成員名單。
- 組員或管理者能在前台或資料庫刪除、修改或隱藏歷史 Audit Log。
- 將角色權限寫死於前端或程式碼判斷中，導致無法在網頁頁面上動態調整特定組員權限。
- 使用固定寬度或難以拆解的嵌套結構，造成手機/平板破版或檢查時難以調整欄位與間距。

---

## 2. 技術方案比較與決策（Approaches）

| 評估方案 | 運作方式 | 優點 | 缺點 / 取捨 | 結論 |
|---|---|---|---|---|
| **方案 A：GitHub Pages + Supabase（PostgreSQL + Auth + RLS + Edge Functions）** | 前端靜態建置託管於 GitHub Pages；後端資料、Email 白名單驗證、防竄改稽核日誌與定時寄信由 Supabase 負責 | 1. 組員免懂 Git，開網頁即即時同步<br>2. PostgreSQL RLS 可從資料庫底層鎖死 `audit_logs` 只增不刪改<br>3. SQL 多條件篩選組員/模組/日期極為彈性<br>4. Edge Function + Resend 免費額度足以覆蓋 Email 提醒 | 需建立免費 Supabase 專案並貼入已備妥的 SQL 與環境變數 | **採用** |
| **方案 B：GitHub Pages + Firebase** | 前端靜態託管 + Firestore / Firebase Auth | Google 帳號一鍵登入方便，具備基本規則限制 | NoSQL 針對多維度 Audit Log 複合篩選與關聯查詢較繁瑣 | 不採用 |
| **方案 C：純 GitHub（GitHub Pages + GitHub Issues API）** | 將任務與公告映射為 GitHub Issues / Labels | 不需額外第三方資料庫帳號 | 強制每位組員都必須註冊 GitHub 並加入 Repo；難以承載動態權限矩陣、Before→After Diff、老師 Meeting 清單與 Email 排程 | 不採用 |

### 2.1 前端技術選型與雙模式架構
- **前端框架**：`Vite` + `React` + `TypeScript`（搭配 `Recharts` 圖表庫與 `@supabase/supabase-js`），透過 GitHub Actions 自動建置並發佈至 GitHub Pages。
- **雙模式資料抽象層（Repository / Adapter Pattern）**：
  - **完整 Demo 版本（無金鑰預設啟用，立即可用）**：內建貼近真實大三專題的**預載隨機示範資料與文件**（4 位白名單成員、12 項含子任務與負責人指派的任務、6 個橫跨學期初到期末的里程碑與老師 Meeting、4 份會議紀錄、5 份可預覽示範文件與 Drive/GitHub 資源、20+ 筆不可變 Audit Log、以及 Email Outbox 模擬寄信紀錄），確保所有頁籤、圖表、行事曆檢視、權限矩陣與 Admin 設定皆可完整操作與驗收；資料採獨立版本化儲存鍵並支援匯出/匯入 JSON 備份及一鍵重置。
  - **Supabase Live Mode（填入 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY` 後自動切換）**：所有讀寫改由 Supabase PostgreSQL + Auth + RLS + Edge Functions 執行。

### 2.2 系統程式與數據嚴格分離（無痛更新架構）
為確保未來更新或擴充網頁程式碼時，**絕對不會覆蓋、重置或遺失既有專案數據**：
1. **程式碼與資料庫完全解耦**：GitHub 倉庫與 GitHub Pages 僅存放純前端程式與靜態建置產物；正式協作資料、白名單、權限與稽核日誌全數存放在外部獨立的 Supabase PostgreSQL 資料庫，推送新版程式碼不會觸動任何線上資料。
2. **向後相容增量遷移（Non-destructive Migrations）**：所有資料庫結構升級皆透過 `supabase/migrations/001_init.sql`、`002_*.sql` 增量執行（只許新增欄位或設定安全預設值，禁止 `DROP TABLE` 或清空既有表格）；初始腳本 `001_init.sql` 的 seed 段落全面加上 `ON CONFLICT DO NOTHING`，重複執行不覆蓋既有管理員設定與資料。
3. **Demo 版資料隔離與自動遷移**：Demo 模式的資料儲存於獨立版本化的 `localStorage` 命名空間（與程式 Bundle 完全分離），程式碼更新時若遇到新增欄位，會由 Schema Migrator 自動補齊預設欄位，不覆蓋使用者在 Demo 中已輸入的任務與設定；同時提供「匯出全部資料 (JSON)」與「匯入還原」按鈕。
4. **本機開發測試隔離**：所有本機開發測試日誌與暫存樣本統一寫入 `.env` 指定的外部 `DATA_DIR`，不混入專案原始碼目錄。

---

## 3. 核心功能模組（8 大模組）

### 模組 1：總覽儀表板與數據圖表（Dashboard & Analytics）
- **KPI 摘要卡片區（`.kpi-grid`）**：
  - 整體任務完成率（已完成 / 總任務數與進度條）
  - 本週完成任務數與進行中任務數
  - 逾期任務警示數（點擊可直接跳轉篩選逾期清單）
  - **下一個里程碑倒數**（名稱、日期、該階段進度）
  - **下一次指導老師 Meeting 倒數**（日期時間、Meet 連結、會前清單完成度）
- **互動數據圖表區（`.chart-grid`，使用 Recharts，支援亮/暗色主題）**：
  1. **任務狀態分佈環形圖（Donut Chart）**：呈現待辦、進行中、待審核、已完成、已逾期比例。
  2. **每週進度趨勢折線/面積圖（Weekly Progress Trend）**：追蹤各週累積完成數與待完成剩餘量。
  3. **組員工作量與完成率堆疊長條圖（Team Workload Bar Chart）**：依負責人顯示各自手上待辦/進行中/待審核/已完成任務數量，一眼辨識分工是否平均。
  4. **操作活躍度長條圖（Activity by Member）**：統計近期各組員在系統內的實際操作次數（來源為 Audit Log）。
- **快速資訊區塊**：最新置頂公告摘要 + **「一鍵匯出本週進度報告（Markdown）」**（彙整本週完成項目、進行中項目、下次老師 Meeting 議程與組員動態）。

### 模組 2：任務與指派（Tasks：Kanban + List 雙檢視）
- **雙檢視切換**：
  - **Kanban 看板檢視**：四欄狀態流轉（`待辦 todo` → `進行中 in_progress` → `待審核 review` → `已完成 done`），支援拖曳或快速按鈕切換狀態。
  - **Table 列表檢視**：Notion 資料庫風格表格，支援欄位排序與快速編輯。
- **任務欄位**：標題、詳細說明、狀態、優先級（`high` / `medium` / `low`）、多選指派負責人（`assignees`）、標籤（如前端/後端/簡報/實驗/文件）、截止日期（`due_date`）、關聯里程碑、子任務檢查清單（`subtasks`）、關聯 Google Drive 檔案連結（`drive_links`）。
- **多維度篩選**：依「只看指派給我的任務」、負責人、狀態、優先級、標籤、是否逾期、關鍵字搜尋即時過濾。

### 模組 3：行程、里程碑與老師 Meeting（Schedule & Google Calendar）
- **站內整合行事曆（支援四種檢視切換）**：
  1. **週檢視（Weekly）**：當週 7 天行程欄，快速檢視本週老師 Meeting、會議與任務截止日。
  2. **月檢視（Monthly）**：整月行事曆網格，依色彩標記事件並支援點擊日期展開檢視。
  3. **專案全期檢視（Project Span：開始 → 結束）**：讀取資料庫 `project_settings.project_start_date` 至 `project_end_date`，繪製橫跨整個專題起訖的甘特時間軸（含各階段區間條、里程碑節點、老師 Meeting 標記與今日進度垂直標線）。
  4. **Google Calendar 團隊日曆**：內嵌團隊共用 Google Calendar。
- **三大事件類型（色彩區分）**：
  - **專案里程碑（Milestone）**：如專題提案、期中簡報、系統整合測試、期末 Demo。
  - **指導老師 Meeting（Advisor Meeting）**：
    - 欄位：會議主題、日期與起訖時間、地點或線上會議連結（Google Meet / Zoom）、**會前準備清單（Pre-meeting Checklist，可勾選確認）**、討論議程（Agenda）、**老師回饋與指導建議（Advisor Feedback）**、關聯會議紀錄。
  - **任務截止日（Task Deadline）**：自動同步 Tasks 中含有截止日的任務。
- **階層式階段甘特圖（Gantt Chart）與細項確認清單**：
  - 專案切分為多個階段（Phase，例如：研究構想與文獻探討、計劃書與系統開發、倫理審查與前導測試、正式施測、資料分析、報告撰寫與發表），每個階段底下展開細項清單與工作項目。
  - **勾選完成自動標註完成者**：任一組員勾選階段細項完成時，系統自動寫入 `completed_by`（完成者姓名/Email）與 `completed_at`（完成時間），同步更新該階段完成百分比、甘特圖進度條與 `audit_logs`。
  - 支援標記前置依賴與 **卡關狀態（Blocked + 原因說明）**，自動彙整進日報／週報警示。

### 模組 4：會議紀錄、任務留言、討論區與 Antigravity 會議發佈管道
- **會議紀錄**：區分「組內討論（Team）」與「指導老師 Meeting（Advisor）」，記錄討論重點、老師回饋與決議，每筆 Action Item 可 **一鍵轉為 To-do 並指派**。
- **預留 Antigravity 會議紀錄一鍵發佈管道**：
  - 使用者在 Antigravity 對話中整理好開會紀錄後，可直接透過預留腳本 `scripts/publish_meeting.mjs`（或在網頁會議紀錄頁點擊「匯入 Antigravity 會議紀錄 JSON / Markdown」）：
    1. 寫入資料庫 `meeting_notes`（若關聯某次指導老師 Meeting，同步更新 `schedule_events.feedback`）。
    2. 自動將內含的待辦行動項目（Action Items）建立至 `tasks` 並指派對應組員。
    3. 同步封存一份結構化 Markdown 至專案 `docs/meetings/YYYY-MM-DD-<slug>.md` 並留下一筆 `audit_logs`。
- **任務內留言（Comments）**：每張任務卡片內支援組員與指導老師即時留言、`@提及` 組員觸發通知並貼附截圖或 Drive 檔案。
- **獨立討論區（Discussions）**：針對跨任務的議題（例如：待與指導老師確認的 8 項研究設計決策、AI 提示詞調校、IRB 審查疑問）進行串列討論，可標記「已定案」並轉建任務。

### 模組 5：公告與自動日報／週報引擎（Announcements & Report Builder）
- 支援發佈公告、分類標籤與置頂（`is_pinned`）。
- **每日／每週總結報告自動化（全於 Admin 網頁設定寫入資料庫）**：
  - **可設定頻率與時程**：各自獨立設定「每日總結（Daily Digest）」與「每週總結（Weekly Report）」的啟用狀態、寄送時間、收件群組（組員全員／指導老師／隊長審核後寄出）。
  - **報告內容區塊自由勾選**：於 Admin 網頁勾選報告要納入的段落，必含：**這一週待辦事項（含負責人與截止日）**、各階段細項完成進度（標註誰完成）、本週完成成果與附件連結、卡關與逾期警示、組員貢獻統計、下次老師 Meeting 議程與待確認事項；同時於站內保留歷史報告歸檔頁。

### 模組 6：附件管理（Google Drive 檔案清單串接 ＋ GitHub）
- **Google Apps Script（GAS）Google Drive 橋接**：於使用者 Google 帳號部署一段約 30 行的輕量 Apps Script 網頁應用程式（不需複雜 Google Cloud OAuth 審查），將 GAS URL 與密鑰存於 Admin 資料庫 `project_settings`，網頁即可即時讀取指定 Google Drive 資料夾內的**真實檔案清單（名稱、類型、更新時間、分享連結）**並支援網頁直接上傳檔案至該 Drive 資料夾，同時自動關聯到任務與附件牆。
- **GitHub 程式碼與模型附件**：支援直接連結 GitHub Repo、PR、Commit 與設計檔案；站內小圖示/截圖亦可選配存於 GitHub 或 Drive。
- **網頁內嵌預覽（Drive Embed）**：支援於抽屜面板直接預覽 Google Docs / Slides / Sheets / PDF。
  - 手機／平板（iOS WebKit 封鎖第三方 Cookie）要能看內嵌預覽，Drive 檔案需設為「知道連結的任何人可檢視」（ISSUE-003）。
  - **引用與筆記（ADR-002）**：每個資源旁都有共用筆記欄（頁碼、引用原文〔選填〕、筆記），全部寫入 Supabase `resource_annotations`（`kind='note'`）；PDF 可切換 PDF.js「選字引用模式」，選取文字後一鍵帶入引用。寫入失敗時保留草稿（ISSUE-004）。

### 模組 7：操作稽核日誌（Audit Log，防竄改可追蹤）
- **全面覆蓋**：所有新增、修改、刪除、狀態變更、階段細項勾選、指派變更、留言討論、權限與白名單異動、Email／報表發送，一律寫入 `audit_logs`。
- **標準資料結構**：
  - `id` (UUID)、`created_at` (TIMESTAMPTZ)、`actor_email`、`actor_name`
  - `module` (`tasks` / `phases` / `announcements` / `schedule` / `meetings` / `discussions` / `resources` / `team` / `settings` / `reports` / `auth`)
  - `action` (`create` / `update` / `delete` / `status_change` / `assign` / `check_item` / `permission_change` / `email_sent`)
  - `target_id`、`target_title`、`before_data` (JSONB)、`after_data` (JSONB)、`summary`
- **防竄改保證**：PostgreSQL RLS 僅允許具備 `audit.view_all` 權限者 `SELECT` 與系統受控 `INSERT`，**全面禁止 `UPDATE` / `DELETE`**。
- **稽核工具**：依組員、模組、動作類型、日期區間、關鍵字篩選，展開查看 Before → After Diff，一鍵匯出 CSV / JSON / Markdown。

### 模組 8：帳號、白名單、動態權限管理與 Email／報表設定（Team & Settings）
- **登入准入機制（Email Whitelist + Magic Link）**：
  - 團隊成員使用 `學號@gms.ndhu.edu.tw` 登入；指導老師（`advisor` 角色）支援 **免密碼 Email Magic Link** 登入，平常只需閱讀 Email 週報，有疑問時點擊報告內的深連結即可直接進入網頁檢視甘特圖、階段進度與留言。
  - 只有存在於 `allowed_emails` 且 `is_active = true` 的 Email 才允許登入與存取資料。
- **獨立「帳號、角色模板與動態權限管理」頁面（100% 寫入資料庫，不寫死）**：
  - **白名單管理區（`allowed_emails`）**：新增組員／指導老師 Email、顯示名稱、預設角色（`admin` / `member` / `advisor`）、停用／重新啟用帳號。
  - **角色預設模板（`role_templates`）**：Admin 可於網頁直接修改 `admin`、`member`、`advisor` 的預設權限組合並寫入資料庫。
  - **動態細項權限矩陣（`member_profiles.permissions`）**：即時切換 14 項細項權限鍵值（`tasks.create`、`tasks.edit_own`、`tasks.edit_any`、`tasks.delete`、`tasks.assign`、`announcements.create`、`announcements.pin_or_delete_any`、`schedule.manage`、`meetings.manage`、`resources.manage`、`audit.view_all`、`audit.export`、`team.manage_permissions`、`settings.manage`），異動同步寫入 `audit_logs`。
- **Email 與報表自動化設定（全部透過 Admin 網頁寫入資料庫）**：
  - **專案與整合設定（`project_settings`）**：專案名稱、指導老師、起訖日期、Google Drive 資料夾連結、GAS Drive Bridge URL、Google Calendar Embed URL。
  - **自動發信與報表規則（`email_automation_settings` / `report_automation_settings`）**：全域寄信開關、事件觸發開關、自訂到期提醒天數陣列（預設 `[3, 1, 0]`）、日報與週報各自的排程時間／收件人／**可自由勾選的報告內容區塊**（含「本週待辦事項」）、可編輯主旨與信件範本。
  - **個人視覺偏好（`user_preferences`）**：配色盤、亮暗模式、玻璃質感、風格與雙欄比例同步寫入資料庫。
  - **Email Outbox 紀錄面板（`email_outbox`）**：即時預覽每一封已觸發/待發送/已發送的提醒信與日／週報內容。

---

## 4. 資料庫結構、真實專案資料與 Supabase 交付清單

> 本專案初始示範資料（姓名、學號、email 已於 2026-12-01 匿名化；真實名單只存於正式 Supabase）獨立存於 [`seed/project-seed.json`](../../seed/project-seed.json)（《腦中的小怪獸製造所》，6 位東華諮臨系成員 `學號@gms.ndhu.edu.tw`、指導老師黃老師、6 大階段與細項確認清單、7 個重要里程碑/老師 Meeting 與 8 項待確認討論事項），與系統程式碼完全隔離。

### 4.1 資料表總覽（PostgreSQL，共 15 張表）
1. `project_settings`：單例專案設定（名稱、描述、指導老師、`project_start_date`、`project_end_date`、Drive 根目錄 URL、`gas_bridge_url`、Google Calendar Embed URL）。
2. `role_templates`：角色預設權限模板（`admin` / `member` / `advisor`）。
3. `email_automation_settings` & `report_automation_settings`：自動寄信與日報/週報排程及內容區塊勾選設定（寫入資料庫，Edge Function 動態讀取）。
4. `user_preferences`：個別組員介面偏好。
5. `allowed_emails`：白名單清單（含學號 Email 與 `advisor`）。
6. `member_profiles`：已授權組員與指導老師資料（含動態 `permissions` JSONB）。
7. `phases` & `phase_checklists`：多階段甘特圖時間軸與細項勾選清單（紀錄 `completed_by`、`completed_at`）。
8. `tasks` & `task_comments`：任務（含阻塞標記、依賴與 Drive/GitHub 附件）及任務內留言討論。
9. `discussions`：跨任務獨立討論區。
10. `announcements`：公告。
11. `schedule_events`：行程、里程碑與指導老師 Meeting（含會前準備清單與回饋）。
12. `meeting_notes`：會議紀錄（支援 Action Items 轉 To-do）。
13. `resources`：資源與 Google Drive / GitHub 附件庫。
14. `audit_logs`：防竄改操作稽核日誌（只許 `INSERT` / `SELECT`）。
15. `email_outbox` & `weekly_reports`：Email 寄送佇列預覽與歷史日報/週報歸檔。

### 4.2 隨專案交付的整合腳本與文件（增量遷移不覆蓋既有數據）
- `supabase/migrations/001_init.sql`（及後續向後相容增量遷移檔 `002_*.sql`，更新程式不破壞既有資料表）。
- `supabase/migrations/001_init.sql`（資料表、RLS、Trigger、Seed，採 `ON CONFLICT DO NOTHING`）與後續增量 `NNN_*.sql`。
- `supabase/functions/send-notification/index.ts` & `supabase/functions/check-due-reminders/index.ts`（涵蓋任務到期、Meeting 提醒與日報／週報自動彙整寄出）。
- `gas/DriveBridge.gs`：約 30 行的 Google Apps Script，負責讀取指定 Google Drive 資料夾檔案清單與接收網頁上傳。
- `scripts/publish_meeting.mjs` & `docs/meetings/`：預留給 Antigravity 一鍵發佈開會紀錄（同步寫入資料庫 `meeting_notes`、轉換待辦任務與歸檔 Markdown）。
- `.github/workflows/deploy.yml` & `.github/workflows/daily-reminders.yml`。
- `docs/SUPABASE_SETUP.md`（含 Supabase、Resend 與 Google Apps Script 三分鐘部署指引）。

---

## 5. UI / 響應式排版設計規範（沿用 NotebookLM Batch Studio 設計系統）

- **視覺血統**：承襲 `notebooklm-batch-studio` v05 的高完成度設計系統（詳見 [`docs/design/LAYOUT_BLUEPRINT.md`](../design/LAYOUT_BLUEPRINT.md)）：
  - **登入後頂部溫暖個人化問候語 ＋ 每日一句微幽默動機幹話**：頁首主視覺處依時段與登入組員 `nickname` 顯示溫暖問候（例如：`「早安，小明。今天想先推進哪一個階段的進度？」`），下方搭配依「當天日期」決定的輕鬆有感、不低俗帶動機的一句話（例如計劃書繳交日等特定日期彩蛋句，或從語錄池依日期輪播），問候語與語錄池皆可在 Admin 網頁編輯並寫入資料庫，也可選擇附帶在每日總結 Email 中。
  - **預設暖紙白 × 森林綠**：`#f4eee6` 溫潤畫布、單層無框線柔和陰影卡片（`border-radius: 20px`）、深森林綠固定側邊 Dock（`#15201a`）搭配平滑有機弧線凹口選取指示器（`.dock-ind`）。
  - **5 組精選雙模式色盤 + 玻璃質感 + 3 種視覺風格**：`forest / sage / espresso / clay / indigo`（各含日光與暗夜模式），可於「設計與自訂」即時切換並記憶至資料庫。
  - **純淨圖示與微互動**：全站**禁用 emoji**，統一使用線條細緻的 Lucide 風格 SVG 圖示；頁內切換統一採用滑動膠囊（`.seg` + `.seg-thumb`）；任何頁面不出現水平捲軸。
- **可調式版面與容器查詢（Container Queries）**：
  - 只有「總覽」首排採用 3 欄節奏（四週熱力日曆 / 掌握度大環圖與趨勢 / 老師 Meeting 與專注計時）搭配 Brainie 風格垂直路線圖（`.path`）；其餘業務頁面採用可拖曳調整欄寬、支援雙擊還原與收合的雙欄版面（`.resizable` + `.col-resizer`）。
  - 以 `@container app` 驅動桌機、平板（iPad）、手機（iPhone：Dock 自動轉為底部導覽列）三端真實重排。

---

## 6. BDD 驗收標準（Given / When / Then）

### 場景 1：Email 白名單登入管制
- **Given** 管理員僅將 `alice@uni.edu.tw` 加入啟用中的 Email 白名單，未加入 `stranger@gmail.com`。
- **When** `stranger@gmail.com` 嘗試透過登入頁進入系統（或在 Live Mode 呼叫資料庫查詢）。
- **Then** 系統拒絕存取並顯示未授權提示，且資料庫層不回傳任何專案資料。

### 場景 2：動態權限矩陣即時生效
- **Given** 管理者在「帳號與權限管理」頁面關閉組員 B 的 `tasks.delete` 與 `announcements.pin_or_delete_any` 權限，並開啟其 `schedule.manage` 權限。
- **When** 切換為組員 B 身分操作系統。
- **Then** 組員 B 無法看到/執行刪除任務或置頂他人公告的操作，但可以新增/編輯指導老師 Meeting 與里程碑；且權限變更本身已寫入 `audit_logs`。

### 場景 3：全操作稽核日誌（Audit Log）防竄改與 Diff 追蹤
- **Given** 組員 A 將任務「完成系統架構圖」的狀態由 `todo` 改為 `in_progress`，並把負責人改指派給組員 B。
- **When** 管理者打開「操作稽核日誌」頁面並依「組員 A」與「tasks」篩選。
- **Then** 列表中出現對應的操作紀錄，展開詳情可清楚看到 `before_data` 與 `after_data` 差異，且畫面上不存在任何刪除或編輯 Log 的按鈕；在 Live Mode 資料庫層亦拒絕任何針對 `audit_logs` 的 `UPDATE` / `DELETE`。

### 場景 4：任務指派與到期 Email 提醒紀錄
- **Given** 系統開啟「任務指派通知」與「到期前 3 天提醒」，且有一個任務將在 2 天後到期。
- **When** 建立並指派該任務，或觸發每日到期檢查。
- **Then** 站內通知中心立即顯示提示，且 `email_outbox`（Email 寄送紀錄頁）產生對應收件人與完整主旨內文的信件紀錄；串接 Resend 後實際寄發 Email。

### 場景 5：指導老師 Meeting 與 Google Calendar 整合
- **Given** 組員在「行程與會議」新增一場指導老師 Meeting，填寫 Meet 連結與 3 項會前準備清單。
- **When** 組員勾選其中 2 項準備項目並點擊「加入 Google 日曆」或「匯出 .ics」。
- **Then** 儀表板即時顯示「下次老師 Meeting 倒數」與 `2/3` 準備進度，點擊加入 Google 日曆可開啟預填完整時間與議程的 Google 日曆建立頁面，且 `.ics` 檔案可正常下載。

### 場景 6：Google Drive 資源內嵌預覽與三端響應式排版
- **Given** 組員新增一個 Google Slides 簡報連結至資源區。
- **When** 任一組員在電腦（1280px）、平板（820px）、手機（390px）檢視該資源與主要頁面。
- **Then** 資源卡片支援網頁內嵌預覽與另開分頁，且三種視窗寬度下皆無水平溢位破版，側邊欄與卡片欄數正確隨斷點收合調整。

---

## 7. 待確認事項（審核後即開始實作）
- 若上述規格無須增減，請確認 **核准此設計規格**，下一步我將依序完成：
  1. 撰寫實作計畫並執行 TDD 測試建置。
  2. 完成前端完整 8 大模組、圖表、響應式 `div` 排版、Demo Mode 與 Live Mode 整合。
  3. 建立所有 Supabase SQL / RLS / Triggers / Edge Functions、GitHub Actions 自動部署設定與串接指南。
