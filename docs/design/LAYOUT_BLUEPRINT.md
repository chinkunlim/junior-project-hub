# Junior Project Hub — 頁面排版與視覺設計藍圖（NotebookLM Studio 風格移植版）

> 本設計藍圖直接承襲 **`notebooklm-batch-studio` v05** 經過多輪實戰打磨的視覺語言與排版架構，去除任何模板味與 AI 感，並針對「大三專案多人協作 + Admin 全網頁資料庫設定 + 全操作稽核追蹤」重新定義元件與頁面配置。

---

## 1. 承襲自 `notebooklm-batch-studio` 的核心設計原則與可用元素

### 1.1 視覺與色彩系統（完全對齊 `studio-theme.css`）
- **溫暖有機基底**：預設 `forest` 日光版採用溫潤紙底 `--canvas: #f4eee6`、純淨卡片 `--surface: #ffffff`、內嵌柔底 `--surface-2: #faf6f0`、森林深綠主色 `--primary: #1f4d3a`、鼠尾草強調色 `--accent: #3f8f6b` 與深墨綠側邊 Dock `--dock-bg: #15201a`。
- **5 組雙模式主題色盤**：`forest`（森林綠）、`sage`（鼠尾草）、`espresso`（濃縮咖啡）、`clay`（陶土紅）、`indigo`（靛藍），每組各自提供經 WCAG AA 對比調校的 **日光（Light）／暗夜（Dark）／自動（Auto）** 三段切換。
- **3 種視覺風格哲學**：`flow`（認知心流，預設圓潤專注）、`editorial`（編輯典藏，襯線標題與寬裕留白）、`practice`（實戰刻意練習，緊湊高效）。
- **玻璃質感開關（Glass Mode）**：可選開啟半透明毛玻璃卡片與柔和光暈背景。
- **嚴格排版紀律**：
  1. **零 Emoji**：畫面不使用任何 emoji，一律使用線條統一的 Lucide 風格 SVG 圖示；文字與圖示不混雜堆砌。
  2. **單層柔和陰影卡片**：`border-radius: 20px`（`--radius-l`），卡片內部以留白與 `--surface-2` 分層，不疊加多層邊框。
  3. **零水平捲軸**：所有表格與 Kanban 均配合斷點重排或彈性寬度，`overflow-x: clip`。
  4. **物理感曲線**：統一使用 `--ease: cubic-bezier(.22, 1, .36, 1)`，支援 `prefers-reduced-motion`。

### 1.2 直接納入的可重用互動元件
1. **固定深色側邊 Dock（`.dock`）＋ 有機弧線凹口選取指示器（`.dock-ind`）**：
   - `position: fixed; top: 0; bottom: 0; left: 0`，收合寬度 `76px`、展開寬度 `216px`（由 `--dock-w` 平滑過渡）。
   - 選中項目使用 SVG 繪製的連續圓角頁籤凹口（`.ind-path` 填色與頁面 `--canvas` 同色，向內容區自然融合）搭配主色圓點（`.ind-dot`），切換頁面或收合 Dock 時動態變形滑動。
   - 頂部放置使用者頭像徽章（`.avatar`），主要頁面與底部工具區（Admin 資料庫設定、設計與自訂、展開/收合鈕）以細分隔線區分。
   - 手機寬度（`<= 640px`）自動轉為底部橫向 Dock 導覽列，弧線凹口同步轉向為向上突出。
2. **滑動膠囊分段切換器（`.seg` + `.seg-thumb`）**：
   - 頁內所有視圖切換（看板/列表、站內行程/Google Calendar、會議紀錄/公告、Admin 四大分頁）皆使用白色滑動膠囊，切換時滑順平移。
3. **總覽頁專屬 3 欄節奏（`.grid-3`）**：
   - **僅總覽頁首排使用三欄**，其餘頁面一律使用可調雙欄或專注閱讀流：
     - 欄 1：**四週團隊協作日曆（`.cal-4w`）與今日動態**（週一到週日 4 列熱力方格，標示今日外框與每日操作活躍強度）。
     - 欄 2：**專案掌握度大環圖（`.big-ring`）與週趨勢**（大圓環進度 + 本週完成/進行中/待審核數據）。
     - 欄 3：**下次指導老師 Meeting 倒數 & 專注節奏**（會前準備清單進度 + 番茄鐘專注計時）。
4. **Brainie 風格垂直路線圖（`.path` + `.ring`）**：
   - 垂直虛線串起各階段「專案里程碑」與「指導老師 Meeting」，每個節點左側顯示獨立 SVG 圓弧進度環（`.ring`），當前活躍節點帶柔光外環（`.current`）。
5. **可拖曳調整欄寬的雙欄版面（`.resizable` + `.col-resizer`）**：
   - 拖曳中間分隔線即時改變左右比例（`--side-pct`），雙擊還原預設；滑過分隔線出現收合鈕（`.col-toggle`），收合後右欄淡出並於角落顯示可拖曳浮動展開鈕（`.side-fab`）。
6. **Container Queries（`@container app`）響應式**：
   - 同時驅動真實裝置視窗與預覽器切換（Desktop / iPad 820px / iPhone 390px），保證三端結構清晰易調。

---

## 2. 全站結構與 `div` 層級樹

```text
<div class="app" id="app">
  └── <div class="shell">
        ├── <aside class="dock">                  <!-- 固定深色側邊欄 (76px / 216px) -->
        │     ├── <div class="dock-head">         <!-- .avatar + 專案簡稱 -->
        │     ├── <div class="dock-track">        <!-- .dock-ind (SVG凹口+圓點) + 6大主要工作頁面 -->
        │     └── <div class="dock-tools">        <!-- Admin資料庫設定 / 設計與自訂 / 展開收合鈕 -->
        └── <main class="main">
              ├── <header class="topbar">         <!-- .brand (點標題回總覽) | .status (連線/成員數) | .actions (匯出週報/快速操作) -->
              └── <div class="views">
                    ├── <section class="view" id="view-overview">      <!-- 總覽：提醒條 + .grid-3 + (.path路線圖 + 組員工作量/Audit動態) -->
                    ├── <section class="view" id="view-tasks">         <!-- 任務：.seg(看板/列表) + .resizable(左清單/右詳情檢查器) -->
                    ├── <section class="view" id="view-schedule">      <!-- 行程：.seg(週檢視/月檢視/專案全期開始→結束/Google Calendar內嵌) + .resizable(老師Meeting準備面板) -->
                    ├── <section class="view" id="view-meetings">      <!-- 會議與公告：.seg(會議紀錄/公告中心) + .resizable(清單/詳細與轉To-do) -->
                    ├── <section class="view" id="view-resources">     <!-- Drive資源：共用資料夾橫幅 + .seg分類 + .resizable(資源網格/Drive內嵌預覽) -->
                    ├── <section class="view" id="view-audit">         <!-- 稽核日誌：防竄改標示 + 篩選列 + 可展開 Before→After Diff 清單 -->
                    ├── <section class="view" id="view-admin">         <!-- Admin資料庫設定中心（4分頁全寫入DB） -->
                    └── <section class="view" id="view-customize">     <!-- 設計與自訂（5色盤/日光暗夜/玻璃/3風格/字體） -->
```

---

## 3. Admin 資料庫設定中心（100% 網頁設定、全部寫入資料庫）

所有管理規則**禁止寫死在程式碼**，統一於 **Admin 後台設定頁（`#view-admin`）** 操作並寫入對應 Supabase 資料表（每次修改同步寫入 `audit_logs`）：

| Admin 分頁 | 網頁操作項目 | 寫入資料庫表 |
|---|---|---|
| **1. 白名單與帳號** | 新增／停用／刪除允許登入的 Email、設定預設姓名與角色 | `allowed_emails`, `member_profiles` |
| **2. 角色與動態權限** | 修改角色預設模板（Admin / Member）；以矩陣開關個別組員的 **14 項細項權限**（即時生效於 UI 與 RLS） | `role_templates`, `member_profiles.permissions` |
| **3. 自動 Email 與排程** | 全域寄信開關、寄件顯示名稱、5 種事件觸發開關（指派/改狀態/重要公告/老師 Meeting 前提醒/任務到期）、自訂到期提醒天數（如 `3, 1, 0`）、每日排程掃描時間與時區、可編輯信件主旨前綴與內文範本 + 檢視 `email_outbox` 紀錄 | `email_automation_settings`, `email_outbox` |
| **4. 專案與外部連結** | 專案中文名稱、簡介、指導老師姓名、**專案開始與結束日期（`project_start_date` / `project_end_date`，驅動專案全期時間軸）**、Google Drive 共享根資料夾網址、Google Calendar Embed URL | `project_settings` |

> 一般組員的個人視覺偏好（5 色盤、日光/暗夜/自動、玻璃質感、3 種風格、Dock 展開狀態、雙欄拖曳比例）則由「設計與自訂（`#view-customize`）」自動儲存至 `user_preferences` 資料表。

---

## 4. Demo 預載資料與「系統／數據嚴格分離」原則

- **開箱即用 Demo 版本**：內建隨機大三專題示範數據、可預覽示範文件、會議紀錄、老師 Meeting 準備清單、稽核日誌與 Email 模擬寄信紀錄，無需先填 Supabase 金鑰即可完整操作全部功能。
- **程式與數據完全分離**：
  - 線上環境：GitHub Pages 靜態程式與 Supabase PostgreSQL 完全分離，更新程式不影響任何資料庫內容；SQL 升級採用增量遷移（`migrations/*.sql`）且不覆蓋既有設定。
  - Demo 環境：資料與程式碼分離存於獨立版本化儲存鍵，更新程式時自動執行向後相容欄位遷移，並提供 JSON 匯出/匯入備份。

---

## 5. 預覽與檢查方式

請打開互動設計原型檢視真實操作手感與每個 `div` 結構區塊：
- 專案內存檔：[layout_v01_notebooklm_style.html](layout_v01_notebooklm_style.html)
- 支援功能：**桌機 / iPad 820px / iPhone 390px 切換**、**週 / 月 / 專案全期（開始→結束）行事曆切換**、**顯示 `div` 結構框線**、**拖曳雙欄分隔線**、**即時切換 5 套 NotebookLM 色盤與日光/暗夜/玻璃模式**，以及測試 **Admin 全網頁資料庫設定面板**。
