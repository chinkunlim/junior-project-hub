# 多角色專業審計報告與重驗清單（《腦中的小怪獸製造所》）

- **紀錄日期**：2026-11-27
- **紀錄緣由**：彙整本對話自「AI 整理資料後發佈到網頁 + 嚴格客戶／程序員／平面設計師檢視」起，歷經三輪不同職業專業視角與終端使用者角度之深度體檢意見。
- **重要原則**：**以下所有建議項目一律視同「尚未完成（`- [ ]`）」**，須於新對話中重新逐項驗證、測試，並重點針對**平面設計師提出的設計美學落差**進行實機視覺重做與三端截圖檢核。
- **關聯文件**：[`SPEC-002`](../specs/002-post-audit-enhancements.md)、[`ISSUE-001`](../known-issues/001-supabase-live-lock-rls-client.md)、[`ISSUE-002`](../known-issues/002-bundle-size-sync-and-modal-a11y.md)、[`TASK-006`](../../.agents/tasks/)

---

## 0. 核心檢討：為何「平面設計師提出的設計感」尚未真正實現？

前次實作（`TASK-005` / Commit `eb1a630`）僅停留在「保守的微調」，並未真正達到平面設計師／商業級設計系統的審美高度，原因有三：

1. **只動到零碎 CSS 與小圖示，沒有重做視覺版面（Art Direction）**：當時只在左側 Dock／空狀態加上單純筆畫的 `MonsterMark`（22–34px）、把 Topbar 次要按鈕收進下拉選單、以及把 `ScheduleGantt` 的幾顆膠囊換成純文字；整站的卡片容器密度、大量重複 `.subcard` 套娃外框、各分頁膠囊氾濫、以及資訊留白節奏並未重新設計。
2. **偏重程式碼靜態指標，缺乏「以人類視覺與截圖審美」為主的驗證**：當時主要仰賴 `taste_auditor.py` 靜態規則檢查與 `tsc`／`vite build` 通過就認定完成，**沒有在真實瀏覽器開啟畫面逐頁檢視視覺比例、字重對比與留白呼吸感**。
3. **與其他對話新增之視覺元件尚待統一整合**：工作樹中另行加入了 Team Chat Drawer 與 Thiings 小怪獸頭像系統，整個網站的色系、頭像語言、卡片圓角與視覺主次必須由設計系統角度統一重整，而非各自堆疊元件。

---

## 1. 多角色專業意見總覽與全面重驗清單（全數待重新驗證）

> 以下每一個項目即使本機已有初步程式實作（見 `§3` 參考 Commit），仍一律以「待重驗 / 待修正 (`- [ ]`)」控管，交由下一個對話逐一測試與升級。

### A. AI 資料整理與一鍵發佈管線

- [ ] **CLI 批次發佈腳本（`scripts/publish_bundle.mjs`）**：驗證支援單一 JSON 一次寫入公告、會議紀錄（含自動歸檔至 `docs/meetings/`）、批次任務、階段調整、討論議題、Drive 資源與行程，並寫入 `audit_logs`；實測 `--dry-run` 與真實 Supabase 寫入。
- [ ] **網頁端 `AiBundleModal`（4 組模板 + 提示詞複製 + 表單精靈 + JSON 匯入）**：
  - [ ] 驗證 4 組預設模板（「週會紀錄＋分工任務」、「老師回饋＋階段調整」、「置頂公告＋Drive 資源」、「完整全類型範本」）切換與匯入正常。
  - [ ] 驗證「複製 AI 整理提示詞」貼給 AI 後產生的 JSON 可直接通過 `parsePublishBundle`。
  - [ ] 驗證「表單精靈模式」可指定任務關聯階段、優先級與多位負責人並正確轉成 JSON 或直接發佈。
  - [ ] 驗證匯入後的「一鍵整包撤銷（`BundleUndoBanner`）」確實以軟刪除（`archived_at`）移入封存保險箱，不執行硬刪除。
  - [ ] **待強化體驗**：目前表單精靈只設定共用階段／優先級／負責人，若使用者想替每張任務單獨指派不同負責人或截止日，需補充逐列設定或更順手的快速指派介面。
- [ ] **Live Mode 原子交易 RPC（`007_atomic_bundle_rpc.sql`）**：確認遠端 Supabase 已套用並於單一交易內原子成功或整包 Rollback。
- [ ] **未來擴充評估（依專案規則 13）**：若後續要讓 Ollama / Open WebUI / 外部 Agent 直接發佈，評估補齊帶 `confirm` 參數的 FastAPI + MCP 工具入口。

---

### B. 嚴格完美主義客戶 / 產品經理（PM）視角

- [ ] **任務檢查器（`TaskInspector`）完整編輯體驗**：實測建立任務後可事後修改標題、詳細說明、截止日期與附件 URL，並於雙模式留下正確 Audit Diff。
- [ ] **任務檢查器 × GAS 雲端上傳串接**：實測選取檔案後透過 `gas/DriveBridge.gs` 上傳至 Google Drive 並自動掛載至 `task.drive_links`（以及未設定 GAS URL 時給予明確中文引導提示）。
- [ ] **首頁「我的今日焦點（`MyFocusCard`）」＋「新手導覽（`OnboardingCard`）」**：確認進站優先看見本人待辦／逾期／卡關任務與未讀通知，圖表與六階段路線圖預設收合且展開切換順暢，新手導覽關閉後可持久化不再跳出。
- [ ] **甘特圖階段日期微調與直開任務檢查器**：實測在 `ScheduleGantt` 調整階段 `start_date`／`end_date`（含起訖日防呆）與點擊關聯任務直接跳轉開啟右欄 `TaskInspector`。
- [ ] **全域快速搜尋（`⌘K`）、精準深層連結（`#view=...&id=...`）、個人通知中心、階段討論串與雙向連動**：逐條實測跨分頁跳轉、已讀確認計數、前置依賴任務完成自動通知、以及軟刪除復原保險箱（`AdminArchiveTab`）。
- [ ] **PM 待補強功能**：
  - [ ] 新手情境測試／期初一鍵套用學期模板（複製階段結構）。
  - [ ] 非工程組員使用的單一會議＋多待辦（個別負責人＋個別截止日）精靈介面。

---

### C. 嚴格完美主義程序員 / 系統架構師（Staff Engineer）視角

- [ ] **路由拆包與首屏瘦身**：驗證 `App.tsx` `React.lazy` + `Suspense` 與 `vite.config.ts` `manualChunks` 維持無 >500 kB chunk 警告。
- [ ] **Supabase Live Mode 樂觀鎖**：實測 `supabaseUpdateTaskWithLock` 在 `expected_updated_at` 過期時確實阻擋覆蓋並拋出明確衝突提示（而非只存在 Demo Mode）。
- [ ] **Supabase Realtime 與單表刷新一致性**：驗證 `presenceAdapter.ts` 共用已登入 `SupabaseClient`、`fetchSingleSupabaseTable` 增量更新對應表並同步更新 `audit_logs`（任務異動時連動刷新 `phases`）。
- [ ] **Modal 鍵盤無障礙（A11y）**：逐一實測所有 Modal（`ModalShell`、`CommandPalette`、`NotificationCenter`、`AiBundleModal`、`ConfirmDialog`）皆支援 `Esc` 關閉、點擊背景遮罩關閉、自動取得初始焦點與 `Tab` Focus Trap。
- [ ] **遠端 Supabase Migration 落地檢查**：於真實 Supabase 資料庫逐一驗證 `001` ～ `008` migration SQL 全部順利執行且無權限或型別衝突。

---

### D. 資安與資料治理（AppSec）視角

- [ ] **XSS / 惡意協議 URL 注入攔截**：實測於任務連結、留言附件、資源庫與 AI Bundle 輸入 `javascript:alert(1)`、`data:text/html,...`、`vbscript:` 與空白字串皆在前端網域層與寫入層被阻擋。
- [ ] **白名單與動態 14 權限越權測試**：驗證非白名單與停用帳號無法進入；驗證 `member` 無法變更設定/白名單/刪除/還原/自審；驗證 `advisor` 可審閱回饋但無法刪除任務或改專案設定。
- [ ] **RLS & `SECURITY DEFINER` RPC 防護**：實測 `006_rls_rpc_and_locks.sql`（`acknowledge_item`、`submit_advisor_review`）與 `007_atomic_bundle_rpc.sql`（`import_publish_bundle`）具備 `SET search_path = public`、`is_whitelisted_user()` 驗證與嚴格 `REVOKE/GRANT`。
- [ ] **GAS Drive Bridge 安全邊界**：確認 `gas/DriveBridge.gs` 15 MB 檔案上限與檔名路徑淨化有效，且 `FOLDER_ID` 嚴格限定於團隊專用獨立 Google Drive 子資料夾（絕不指向個人雲端根目錄）。

---

### E. 平面設計師 & UI/UX 互動設計師視角（🚨 尚未實現，下輪最高優先重做）

- [ ] **徹底解決全站「膠囊標籤氾濫（Pill Fatigue）」**：檢視目前尚未清理的 `OverviewRoadmap`、`TaskKanban`、`TaskTable`、`MeetingsView`、`AnnouncementsPanel`、`DiscussionsPanel`、`AdminView`，將次要分類、計數、時間與作者從多色 `.pill-tag` 收斂成乾淨字級層次與純文字元資料，每張卡片原則只保留 **1 個**主狀態色標。
- [ ] **打破「卡片裡再包灰色小框（`.subcard` 套娃）」的 AI 模板感**：減少無謂巢狀邊框與重疊背景色塊，改用更細緻的留白（whitespace）、微弱分割線（hairline dividers）、與明確區塊標題建立閱讀節奏。
- [ ] **建立真正有雜誌／工作室質感的排版階梯（Typographic Scale）**：拉開頁首大標、卡片主標、次要說明、與 `mono` 元資料的字級・字重・對比度；強化重要行動按鈕與次要連結的視覺主次，讓眼睛 1 秒定錨。
- [ ] **統一《腦中的小怪獸製造所》視覺系統與品牌個性**：整合 `MonsterMark` 品牌標誌、Thiings 風格小怪獸頭像與各分頁 Empty State，確保亮色／暗色／5 組配色（`forest` / `sage` / `espresso` / `clay` / `indigo`）與 3 種風格（`flow` / `editorial` / `practice`）之下皆維持協調對比度與高級感。
- [ ] **精煉右欄 `TaskInspector` 與 `AdminView` 密度**：重新排版表單與控制項群組，改善平板／桌機單欄閱讀與捲動疲勞，並確認 Topbar 與 `.user-menu-pop` 在手機端無擠壓溢位。
- [ ] **實機截圖與人眼審美驗收**：在真實 Chrome 擷取各主要分頁在 **Desktop (`1280x800`)、Tablet (`820x1024`)、Mobile (`390x844`)** 的完整截圖並逐張檢核視覺質感。

---

### F. QA 測試工程師 & 東華師生終端使用者視角

- [ ] **重跑全量自動化測試（含灌資料 / 誤操作 / 資安壓測）**：執行 `node --test`、`pnpm run typecheck`、`pnpm run build`、`python3 scripts/agentctl.py check`，確認含 `test/comprehensiveChaosSecurity.test.mjs` 在內全數通過。
- [ ] **真實 Chrome 互動全流程 + 3 視口 RWD 實測**：實際用 Chrome 點擊完整流程（登入閘道 → 我的今日焦點 → 新手導覽 → 任務建立／檢查器修改／看板拖拉 → 甘特提前啟動／日期調整／階段討論 → 會議與 AI Bundle 匯入與撤銷 → 個人通知與全域搜尋 → Team Chat／線上同編警示 → 指導老師審閱 → Admin 權限與封存保險箱 → `1280x800` / `820x1024` / `390x844` 無水平溢位）。
- [ ] **師生實戰體驗確認**：確認手機開會現場（`< 640px`）單手點擊、底部 Dock 與彈窗關閉不會誤觸或卡住。

---

## 2. 附錄：外部群組推播（LINE / Discord Webhook）決策備查

* **決策狀態**：暫緩放棄（`SPEC-002` 列為 Out of scope），保留設計脈絡以備日後有需要再啟用：
  1. **LINE Notify 已於 2025/03/31 停用**，若要推播至指定 LINE 群組必須改用 **LINE Messaging API**（免費官方帳號 Bot 拉入群組取 `groupId`）。
  2. LINE 免費版每月僅 200 則 Push Message 額度，且採「群組人數 × 發送次數」計算；Discord Webhook 則無則數限制。
  3. 為避免資訊轟炸，當時共識為：**預設靜音日常微調 + 每日單則定時摘要卡片（Daily Digest）+ 重要公告／會議紀錄手動勾選推播**。

---

## 3. 目前程式基準參考（供下個對話對照用）

以下為本對話已寫入程式並推上 GitHub 的基準 Commit（供新對話檢查現況時對照；所有功能與設計仍依上列清單重新驗收）：

* `5d1f725` — 每階段獨立討論串與已解決追蹤
* `8cc78d2` — 個人通知中心與未讀計數
* `16ed4f1` — 即時同步、封存保險箱、全域搜尋、深層連結、已讀確認、任務依賴、`@` 提示、老師審閱列
* `854d544` — 即時在線頭像列與同編衝突警示
* `4dfd7d3` — 解決 `ISSUE-001` 與 `ISSUE-002`（Supabase 樂觀鎖、RLS RPC `006`、共用 Client、Vite 拆包、Modal A11y）
* `15956dd` — `publish_bundle.mjs`、`AiBundleModal`、`TaskInspector` 編輯與 GAS 上傳、甘特日期編輯與直開任務、`MyFocusCard`
* `eb1a630` — 初版 Topbar 收斂與 `MonsterMark`（視覺成效不足，列為下輪重做重點）
* `18fcf5c` — `AiBundleModal` 4 組模板／提示詞／精靈、`OnboardingCard`、單表刷新、`DriveBridge.gs` 上傳防護、CI build 檢查
* `34a6876` — `assertSafeHttpUrl` XSS 連結攔截、原子交易 RPC `007`、表單精靈階段/優先級/負責人＋整包撤銷、`comprehensiveChaosSecurity.test.mjs` 壓測
