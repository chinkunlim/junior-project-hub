# 多角色專業審計報告與完整未刪減重驗清單（《腦中的小怪獸製造所》）

- **紀錄日期**：2026-11-27
- **紀錄緣由**：完整保留本對話從「AI 整理資料後發佈到網頁 + 嚴格客戶／程序員／平面設計師檢視」起，歷經三輪不同職業專業視角與終端使用者角度之**一字不漏、無省略版**深度體檢紀錄與重驗清單。
- **重要原則**：**本文件所有建議項目一律視同「尚未完成（`- [ ]`）」**，須於新對話重新逐條驗證、測試與升級（即使部分項目在程式碼中已有初步實作，亦不得跳過實機檢查）。
- **關聯文件**：[`SPEC-002`](../specs/002-post-audit-enhancements.md)、[`ISSUE-001`](../known-issues/001-supabase-live-lock-rls-client.md)、[`ISSUE-002`](../known-issues/002-bundle-size-sync-and-modal-a11y.md)、[`TASK-006`](../../.agents/tasks/TASK-006-multi-role-audit-report.json)


---

## ★ 2026-12-01 重驗狀態（Claude Code）

> 依本文件「未實測不得打勾」原則，只把**有證據**的項目列為已驗證；下方原始清單保留不改，以此表為準。
> 證據代號：**T** = `node --test`（84 項）、**E** = `pnpm run test:e2e`（Playwright，Demo 模式 desktop＋phone，10 項）、**B** = Claude 內建瀏覽器實際操作、**C** = 程式碼／SQL 契約測試（未在正式 Supabase 執行）。

| 範圍 | 項目 | 狀態 | 證據 |
|---|---|---|---|
| §1.1 | `publish_bundle.mjs`、`AiBundleModal`（含 Demo 模式匯入） | ✅ 已驗證 | T（publishBundle）、E（開啟／Esc 關閉） |
| §1.1 / §2.2 | 規則 13（FastAPI＋MCP）定位 | ✅ 已決定 | PROJECT_RULES §3、ADR-001 |
| §1.2-2 | 我的今日焦點收斂、放在最上方 | ✅ 已驗證 | E（焦點在導覽之前）、B |
| §1.2-4 | 甘特圖階段日期／名稱微調 | ✅ 畫面存在 | B |
| §1.2-1 / §1.2-6 | 檢查器編修內容、GAS 上傳附件 | 🟡 程式存在，未實測 | C |
| §1.2-5 | LINE / Discord 推播 | ⏸ 暫緩 | ADR-005 |
| §1.3-1 | 路由拆包、vendor chunk | ✅ 已驗證 | build（主程式 211 KB，ISSUE-005） |
| §1.3-2 / §3 | 樂觀鎖、批次原子交易 | 🟡 契約測試 | T（issueFixes、SQL contract）；正式 DB 未測 |
| §1.3-3 / §2.3 | RLS／RPC 與 001–013 migration 已套用到正式 Supabase | ✅ 已套用（2026-12-03）；RLS 實際行為待兩帳號實測 | `supabase migration list --remote`：001–013 applied |
| §1.3-4 | Presence 共用登入 client | ✅（且改為 private channel） | T、ADR-003 |
| §1.3-5 / §3 | Realtime 單表／逐列更新、audit 與 phases 一致 | ✅ 程式＋測試 | T（realtimeSync）、ISSUE-007；正式環境待 TASK-007 |
| §1.3-6 | Modal Esc／Focus Trap、真實瀏覽器 E2E | ✅ 已驗證 | E |
| §2.3 | GAS Bridge 只限專題資料夾、Token 必填 | ✅ 程式＋測試（待重新部署） | T（driveBridgeGas）、ISSUE-008 |
| §2.3 | audit_logs 不可改刪 | 🟡 契約測試 | T（SQL contract） |
| §2.4 | 三視口 RWD | 🟡 desktop＋phone 已驗、tablet 未驗 | E |
| §2.4 | 5 色票 × 亮暗 × 3 風格對比度 | ⬜ 未驗證 | — |
| §2.5 | 自動化測試全數通過；混沌／資安測試 | ✅ | T（含 comprehensiveChaosSecurity） |
| §2.5 | Kanban 拖拉、Recharts RWD 的 E2E | ⬜ 未涵蓋 | — |
| §2.6 | 老師 Magic Link 路徑、組員手機實戰路徑 | ⬜ 需真機＋Live | — |
| §2.1 | 學期範本複製、非工程組員會議精靈逐條指派 | ⬜ 未實作 | — |
| §3 | 表單精靈「每張任務各自負責人／截止日」 | ⬜ 未實作（目前整批共用） | — |
| §1.4 | 平面設計四大扣分點（Pill、品牌、字級、檢查器節奏） | 🟡 部分改善（TASK-005/006），需設計師複審 | B |

---

## 0. 核心檢討：為何「平面設計師的設計感」尚未真正實現？

前次實作（`TASK-005` / Commit `eb1a630`）僅做了保守的局部微調，未能達到真正的平面設計與工作室等級審美，原因有三：

1. **僅執行局部 CSS／圖示微調，未進行全站版面美術指導（Art Direction）**：當時只在 Dock 與空狀態放了極簡線條 `MonsterMark`、收合 Topbar 次要項目、以及調整 `ScheduleGantt` 的兩顆膠囊與 `.h2` 字級；然而全站（`OverviewRoadmap`、`TaskKanban`、`TaskTable`、`MeetingsView`、`AnnouncementsPanel`、`DiscussionsPanel`、`AdminView`）依然充斥多色 `.pill-tag` 與 `.subcard` 套娃邊框。
2. **偏重靜態指標、未做真實瀏覽器視覺與截圖審核**：當時僅依賴 `taste_auditor.py`（100/100）靜態檢查通過，沒有在真實 Chrome 開啟每個分頁截圖，以人眼核對留白節奏、對比度、字級階層與視覺主次。
3. **跨對話視覺系統待整併**：工作區另有平行對話實作 Team Chat Drawer 與 Thiings 風格小怪獸頭像，視覺系統須由頂層統一重整，而非各自累加。

---

## 1. 第一輪原貌完整紀錄：AI 發佈＋嚴格客戶／程序員／平面設計師（無刪減重驗清單）

### 1.1 「資料經由 AI 整理後，幫你發佈到網頁」評估與缺口

* **當時現況盤點**：
  * `scripts/publish_meeting.mjs` 僅能解析 JSON/Markdown 會議紀錄、歸檔至 `docs/meetings/YYYY-MM-DD-<slug>.md` 並寫入 Supabase。
  * `MeetingNotesPanel.tsx` 僅支援在網頁端貼入 JSON/Markdown 會議紀錄。
* **完整待重驗缺口**：
  - [ ] **全類型一鍵批次發佈 CLI（`scripts/publish_bundle.mjs`）**：支援單一組合包一次發佈「公告＋多張任務＋階段進度更新＋討論議題＋Google Drive 資源＋會議紀錄＋行程」。
  - [ ] **網頁端「AI 全類型批次發佈匯入台（`AiBundleModal`）」**：支援於 Demo Mode 與 Live Mode 雙模式使用（含 4 組模板、複製 AI 提示詞、表單精靈與 JSON 預覽）。
  - [ ] **Demo Mode 無法直推限制**：CLI 腳本是寫入 Supabase（Live Mode）；在 Demo Mode 下只能由 AI 輸出 JSON（或使用表單精靈）匯入瀏覽器，需實測確認此流程順暢無阻。
  - [ ] **核心規則 13（MCP Server / AI 共用服務層）**：評估未來是否補齊 FastAPI + `entrypoints/mcp_server.py`，提供帶 `confirm` 參數的統一 MCP 工具供 AI 直接發佈。

---

### 1.2 嚴格、完美主義「客戶」視角：6 大痛點與可整合需求

1. **任務建立後在檢查器修改核心內容**
   - [ ] 實測在 `TaskInspector.tsx` 直接編修**任務標題、詳細說明、截止日期、與附件連結**（解決原先只能建卡時填寫、事後只能改狀態/優先級/階段/負責人/子任務的痛點）。
2. **首頁資訊過載，收斂為「我的今日焦點（My Focus）」**
   - [ ] 實測 `OverviewView.tsx` 頂部收斂為個人行動清單（「我今天該做哪 3 件事？誰 @ 了我？哪裡卡關？」），將雙圖表與六階段路線圖／Audit Feed 改為預設收合、可隨時展開之折疊區塊。
3. **「AI 全類型批次發佈包」工作流**
   - [ ] 實測開會完交給 AI 整理後，於單一入口**一次發佈整包（公告＋會議紀錄＋多張任務＋階段更新＋雲端連結）**，無須分去 4 個分頁複製貼上。
4. **甘特圖階段日期微調與直跳任務檢查器**
   - [ ] 實測於 `ScheduleGantt.tsx` 直接微調 6 階段起訖日與名稱／檢核，並點擊階段下的任務直開右側 `TaskInspector`。
5. **台灣大學生常用推播管道（LINE / Discord Webhook）**
   - [ ] （已由使用者確認**暫緩放棄**，詳見 `§4 附錄` 備查。）
6. **任務附件與 GAS 上傳器打通**
   - [ ] 實測在 `TaskInspector` 內直接選檔觸發 `gas/DriveBridge.gs` 上傳至 Google Drive，並自動掛載為該任務附件連結（不再只能手動貼 URL）。

---

### 1.3 嚴格、完美主義「程序員」視角：6 大工程弱點

1. **單一 JS Bundle 過大（原本 `1,152 kB`，gzip `324 kB`）**
   - [ ] 驗證 `App.tsx` 以 `React.lazy` + `Suspense` 拆分 8 個分頁，搭配 `vite.config.ts` 的 `manualChunks` 拆分 `vendor-charts` / `vendor-supabase` / `vendor-react`，確保 `pnpm run build` **無 >500 kB chunk 警告**且首屏大幅瘦身。
2. **樂觀鎖（Optimistic Lock）在 Supabase Live Mode 落地**
   - [ ] 實測 `supabaseRepository.ts` / `supabaseCollabHelpers.ts` 的 `updateTask` 確實使用 `.eq("updated_at", expected_updated_at)` 條件鎖，並在 0 列受影響時拋出衝突錯誤（不只有 Demo Mode 有效）。
3. **Live Mode 的 RLS 權限斷層修補**
   - [ ] 驗證 `submitAdvisorReview`（`advisor` 寫入階段／會議審查意見）與 `acknowledgeItem`（`member` 寫入公告／會議已讀 `acknowledged_by`）透過 `006_rls_rpc_and_locks.sql` 的 `SECURITY DEFINER` RPC（或細粒度 Policy）在啟用嚴格 RLS 的真實 Supabase 下能成功寫入並留下 `audit_logs`。
4. **Presence 共用單一已登入 Supabase Client**
   - [ ] 驗證 `presenceAdapter.ts` 複用 `supabaseRepository.ts` 維護的單一已登入 Auth Client（而非另建獨立匿名 `createClient` 導致私有 Realtime channel JWT 驗證失敗）。
5. **Realtime 同步從「全表重抓 19 張表」改為單表增量更新**
   - [ ] 驗證 `useLiveSync`、`supabaseLoader.ts` 與 `runAction` 依變更表名僅重拉變更集合（及連動 `audit_logs` / `phases`），不再每次操作都打 19 次查詢。
6. **Modal 鍵盤無障礙（A11y）與真實瀏覽器 E2E 測試**
   - [ ] 驗證 `ModalShell.tsx`（及全域搜尋／通知中心等所有彈窗）完整支援 `Escape` 關閉、點擊背景遮罩關閉、自動 Focus 與 `Tab` Focus Trap。
   - [ ] 完成真實 Chrome 瀏覽器互動 E2E 與 3 視口 RWD 實測（補齊只跑 Node Mock 測試的盲區）。

---

### 1.4 嚴格、完美主義「平面設計師」視角：完整原話與 4 大扣分點（🚨 下輪最高優先徹底重做）

* **當時評價與已達標基礎（保留不可破壞）**：
  * 當時總評約 **78 / 100**（高於多數學生專題與制式 AI 介面，但距離 Linear / Craft / Notion 等一線商業產品還差「克制」與「品牌性格」）。
  * **必須保留的優點**：
    * 色彩系統克制且具雜誌感（`tokens.css` 的 5 套色票：暖紙底 `#f4eee6` 搭深森綠 `#1f4d3a` 等低飽和編輯感配色，完全避開廉價紫藍漸層 AI slop）。
    * 細節系統一致：零 Emoji、純筆畫 SVG 圖示、`tabular-nums` 數字對齊、以及 `styles.css` 的 NotebookLM 弧線凹口 Dock 與滑動膠囊。

* **當時點出的 4 個核心扣分點與明確解法（原封不動列入重做與重驗）**：

  1. **「膠囊標籤氾濫（Pill Fatigue）」與 Topbar 過載**
     * **問題現象**：隨著功能不斷疊加，頂部工具列同時擠了：模式燈號、在線成員頭像、白名單數、Demo 身分切換、搜尋按鈕、通知鈴、匯出、新增任務、登出；階段卡片與各列表上也常同時出現 3–4 顆彩色 `.pill-tag`。
     * **必須落實的解法**：
       - [ ] 頂部只保留 3–4 個高頻核心動作（搜尋、通知、在線頭像、主按鈕），其餘收進使用者頭像下拉選單（並確保所有頁面同步維持乾淨不回漲）。
       - [ ] 全站所有卡片（不僅 `ScheduleGantt`，含 `OverviewRoadmap`、`TaskKanban`、`TaskTable`、`MeetingNotesPanel`、`AnnouncementsPanel`、`DiscussionsPanel`）標籤改為**「1 個主狀態色塊＋其餘純文字元資料」**，把視覺焦點還給標題與主按鈕。

  2. **缺少《腦中的小怪獸製造所》專屬品牌記憶點**
     * **問題現象**：目前視覺偏向「冷靜、克制的顧問工作室工具」，缺乏獨一無二的角色／品牌印記。
     * **必須落實的解法**：
       - [ ] 在**登入頁（`LoginGate`）、側邊欄徽章（`DockNav`）、以及各分頁的空狀態（`EmptyState`）** 設計真正精緻、具設計感的極簡單色線條小怪獸幾何標誌與品牌視覺排版（並統一整合工作區既有的 Thiings 小怪獸頭像系統），讓它立刻從「好用模板」升級成「有靈魂的專屬作品」。

  3. **字級階層（Typographic Scale）偏平**
     * **問題現象**：頁面大標、區塊標（16–18.5px）與正文（13.5–14px）的對比不夠拉開，掃讀時眼睛不容易第一秒定錨。
     * **必須落實的解法**：
       - [ ] 實質拉開 H1 / H2 字級、字重與行高節奏，調整卡片之間的留白呼吸感（`--gap` / `--card-pad` / 區塊間距），消除大面積 `.subcard` 套娃灰框，讓高級感與編輯雜誌層次明確浮現。

  4. **檢查器與表單的視覺節奏偏緊**
     * **問題現象**：`TaskInspector` 右側面板（以及管理後台 `AdminView`）塞了大量控制項，資訊壓迫感重。
     * **必須落實的解法**：
       - [ ] 將 `TaskInspector` 重整為清晰、有呼吸感的四大區塊分組（**基本資訊 / 執行進度 / 依賴與附件 / 留言討論**），並柔化次要標籤與分隔節奏，實際在瀏覽器中檢查舒適度，不可只是機械式加一條 1px `border-top`。

---

## 2. 第二輪完整紀錄：6 大職業專業視角總審（無刪減清單）

> 當時評估分數為程式微調後之階段參考分（PM 88 / 架構 86 / 資安 85 / UI 86 / QA 76 / 師生 87），下列**仍可追高的全部缺口與驗收項目全數列入重驗**：

### 2.1 產品經理（PM）視角
- [ ] 實測站內可關閉之**新手上手引導（Onboarding Checklist / `OnboardingCard`）**確實協助初次進站組員完成核心操作。
- [ ] **學期範本複製能力**：評估並實作快速複製既有階段結構（適用於下學期或不同子專案重用）。
- [ ] **非工程組員專用會議精靈**：擴充單一會議紀錄＋逐條獨立指派負責人／截止日之表單引導（不強制要求寫 JSON）。

### 2.2 資深系統架構師（Staff Engineer）視角
- [ ] 檢核 `useHubApp` 的 `runAction` 單表刷新行為（Demo Mode vs Live Mode）與高併發下「樂觀更新 UI + 局部合併」是否無競態或陳舊快取。
- [ ] 檢核單向分層規則：`entrypoints/ui` ➔ `adapters` ➔ `domain` ➔ `config`，Zero I/O in `domain/`，透過 `python3 scripts/agentctl.py check` 驗證。
- [ ] 確認規則 13（FastAPI + `mcp_server.py` 與網頁共用 services）在本專案靜態架構（`ADR-001`）下的定位或未來擴充計畫是否明確紀錄。

### 2.3 資安與資料治理工程師（AppSec）視角
- [ ] **遠端 Supabase 全量 Migration 同步驗證**：逐一確認 `001` ～ `008`（包含 `006_rls_rpc_and_locks.sql`、`007_atomic_bundle_rpc.sql`、`008_team_chat_and_avatars.sql`）已套用至線上 Supabase 且所有 RLS／RPC 邊界測試通過。
- [ ] **GAS Bridge 安全範圍確認**：驗證 `gas/DriveBridge.gs` 的 `FOLDER_ID` 僅綁定專題獨立子資料夾，且已考慮 `gas_bridge_token` 下發至白名單登入成員端之權限風險控管。
- [ ] **軟刪除與不可竄改 Audit Log 驗證**：確認資料庫無任何 `DELETE` 誤刪與 `audit_logs` `UPDATE`/`DELETE` 遭觸發器阻擋。

### 2.4 UI / 平面與互動設計師視角
- [ ] 以真實 Chrome 實機驗證 **Desktop (`1280x800`)、Tablet (`820x1024`)、Mobile (`390x844`)** 三視口下之卡片密度、右欄檢查器／後台捲動長度、底部 Dock 熱區、及與 Team Chat Drawer 並存時的畫面協調性。
- [ ] 檢驗 5 組主題色票（`forest` / `sage` / `espresso` / `clay` / `indigo`）× 亮暗模式 × 3 種風格（`flow` / `editorial` / `practice`）的對比度與美感。

### 2.5 QA / 測試工程師視角
- [ ] 執行全部自動化 Node / Mock 測試（確認 `51/51` 或以上全數通過，包含最新 Team Chat 與 Avatar 測試）。
- [ ] **補齊真實瀏覽器自動化 E2E（解決零真實瀏覽器 E2E 短板）**：在真實 Chrome 實測 Recharts RWD 寬高、Kanban 拖拉事件、Modal `Esc` 與 `Tab` Focus Trap、以及 3 種視口無水平溢位（`scrollWidth <= innerWidth`）。

### 2.6 指導老師與專題組員（真實終端使用者）視角
- [ ] **指導老師實測路徑**：免密碼 Magic Link 登入流程 → 首頁 `AdvisorReviewCard` 審閱階段與會議紀錄 → 回饋同步顯示於時間軸與週報。
- [ ] **專題組員實戰路徑**：手機開會現場（`< 640px`）單手操作、修改任務錯字／期限、任務卡直接 GAS 上傳附件、階段下開討論並標記解決、雙人同時開啟同張任務看見碰撞警示且不覆蓋、使用 `⌘K` 秒跳目標。

---

## 3. 第三輪完整紀錄：AI 模板補齊後的細部體檢缺口（無刪減清單）

- [ ] **表單精靈逐筆指派能力**：驗證 `AiBundleModal` 表單精靈目前為整批共同階段／優先級／負責人，評估或補強「每張任務獨立指定負責人與截止日」。
- [ ] **批次匯入單一交易（Live Mode）**：驗證 `007_atomic_bundle_rpc.sql` 確實在失敗時整包 Rollback，且回傳的 `created_ids` 能支援前端一鍵整包軟刪除撤銷（在 Demo Mode 與 Live Mode 下皆實測 `BundleUndoBanner`）。
- [ ] **單表刷新時的 `audit_logs` 與 `phases` 一致性**：實測修改任務後，`AuditView` 與 `OverviewRoadmap` 裡的最近操作軌跡及階段自動啟動狀態立即同步，不需手動切頁才出現。
- [ ] **大量灌資料、人為誤操作與紅隊資安測試重驗**：重跑並檢核 `test/comprehensiveChaosSecurity.test.mjs`（40+ 筆任務、多討論與 `@mention` 留言、損壞 `localStorage` 自動回復、反向日期、過期樂觀鎖、XSS URI 注入、越權封鎖、軟刪除保留）。

---

## 4. 附錄：外部群組推播（LINE Messaging API / Discord Webhook）決策備查

* **決策狀態**：經使用者確認**先放棄（`SPEC-002` 列為 Out of scope）**，但完整保留討論脈絡以便未來啟用時查考：
  1. **LINE Notify 已於 2025/03/31 停止服務**：推播至指定 LINE 群組必須改用 **LINE Messaging API**（建立免費 LINE 官方帳號 Bot 並拉入專題群組，取得 `groupId` 存於 `.env` / Supabase Secrets）。
  2. **額度計費規則**：LINE 官方帳號免費方案每月 200 則 Push Message，且採「**群組人數 × 發送次數**」扣款（例：5 人群組每次推播扣 5 則，免費約 40 次/月）。**Discord Webhook** 則完全免費、無則數限制，且可分頻道發送。
  3. **建議防資訊轟炸三層控制**：
     - 預設靜音：日常改任務狀態、勾子任務、編修文字完全不推群組。
     - 每日定時摘要（Daily Digest）：每天固定時段發 1 張精簡 LINE Flex Message（今日進度、48h 到期任務、未解決討論數、直達連結）。
     - 重大事件手動勾選推播：置頂公告、AI 批次發佈會議紀錄時提供預設不勾選之「同步推播至群組」核取方塊。

---

## 5. 目前程式基準 Commit 對照表（供新對話檢查現況用）

以下為先前對話已完成並推送至 `origin/main` 之程式碼參考基準（注意：新對話仍必須依本文件 `§1` ～ `§3` 的 `- [ ]` 清單逐項重驗與視覺重做）：

| Commit SHA | 內容摘要 |
|---|---|
| `5d1f725` | 每階段獨立討論串與已解決追蹤（`PhaseDiscussionBox`、`004` migration） |
| `8cc78d2` | 個人通知中心（`NotificationCenter`）與未讀狀態持久化 |
| `16ed4f1` | 即時同步、封存保險箱、全域搜尋 `⌘K`、深層連結、已讀確認、任務依賴、`@` 自動補全、老師審閱列（`005` migration） |
| `854d544` | 即時在線成員頭像列（`PresenceBar`）與同編衝突提示（`EditingConflictNotice`） |
| `4dfd7d3` | 修復 `ISSUE-001` & `ISSUE-002`（Live 樂觀鎖、RLS RPC `006`、共用 Auth Client、Vite 路由拆包、Modal 鍵盤無障礙） |
| `15956dd` | `publish_bundle.mjs`、`AiBundleModal`、`TaskInspector` 編輯與 GAS 上傳、甘特日期微調與直開任務、`MyFocusCard` |
| `eb1a630` | 初版 Topbar 收斂與 `MonsterMark`（**平面設計視覺未達標，列為 `TASK-006` 徹底重做重點**） |
| `18fcf5c` | `AiBundleModal` 4 組模板／提示詞複製／表單精靈、`OnboardingCard`、單表刷新、`DriveBridge.gs` 15MB/檔名淨化、CI build gate |
| `34a6876` | `assertSafeHttpUrl` XSS URL 防護、原子交易 RPC `007`、表單精靈階段/優先級/負責人＋整包撤銷、`comprehensiveChaosSecurity.test.mjs` |
| `d983e34` | 平行對話：端對端加密 Team Chat、Thiings 小怪獸頭像、AI 聚焦匯出與平板 RWD 調整 |
| `007c565` | 多角色審計報告初版、更新 `SPEC-002`/`ARCHITECTURE`/`CHANGELOG`/`README` 與立項 `TASK-006` |
