# SPEC-002：全面體檢優化、AI 批次發佈與視覺精修規格

- **狀態**：In Verification（全部建議與平面視覺重做清單彙整於 [`MULTI_ROLE_AUDIT_REPORT.md`](../design/MULTI_ROLE_AUDIT_REPORT.md)，待新對話重測與視覺重設計後再結案）
- **日期**：2026-11-27
- **相關任務 / ADR**：`TASK-003`、`TASK-004`、`TASK-005`、`TASK-006` / `ADR-001`、`ISSUE-001`、`ISSUE-002`

## 1. 目標

整合產品體驗（嚴格客戶視角）、工程品質（嚴格程序員視角）與市場審美（平面設計師視角）三方面體檢結論，在不破壞雙模式架構（`ADR-001`）、軟刪除歸檔與雙向聯動的前提下，補齊 AI 全類型一鍵發佈、任務與甘特圖即時編修、個人焦點收斂、工程技術債修復與視覺減法升級。

## 2. 使用情境

1. **AI 整理後批次發佈**：使用者將會議逐字稿、老師 LINE 交辦事項或資料清單交給 AI 整理成結構化資料包，審閱後透過 CLI 或網頁匯入台一次發佈公告、會議紀錄、批次任務、階段進度更新、討論議題與 Google Drive 資源。
2. **日常任務與排程維運**：組員在 `TaskInspector` 直接編修誤填的任務標題、說明、截止日期、附件連結或直接透過 GAS 上傳附件；在 `ScheduleGantt` 微調階段起訖日並從階段任務直開檢查器。
3. **每日開啟首頁掌握焦點**：組員開啟 `OverviewView` 時先看到「我的今日焦點（My Focus）」行動清單（待辦、被 `@` 提及、卡關任務），再視需要展開統計圖表與操作軌跡。
4. **群組外部推播（待確認鎖定）**：系統定時或依手動勾選將精簡摘要推播至專題外部通訊群組（LINE / Discord），避免日常操作資訊轟炸。

## 3. 需求

### 必須（Must）

1. **AI 全類型批次發佈管線（`TASK-003`）**
   - 新增統一 CLI 腳本 `scripts/publish_bundle.mjs`，支援單一 JSON / Markdown 組合包同時寫入：公告（`announcements`）、會議紀錄（`meeting_notes` + `docs/meetings/` 歸檔）、批次任務（`tasks`）、階段更新（`phases`）、討論議題（`discussions`）與雲端資源（`resources`），並留下 `audit_logs`。
   - 新增網頁端「AI 批次發佈匯入台」Modal：支援在 Live Mode 與 Demo Mode 貼上統一結構 JSON 後預覽筆數並一鍵匯入。
   - 依專案核心規則 13 預留帶 `confirm` 參數的統一 MCP 寫入介面規格，確保人工 / AI 寫入具防呆確認。

2. **客戶體驗與編修能力強化（`TASK-003`）**
   - `web/src/components/TaskInspector.tsx`：補齊事後編輯任務**標題、詳細說明、截止日期、附件連結**，保留雙向聯動、樂觀鎖檢查與稽核軌跡。
   - `web/src/components/TaskInspector.tsx` × GAS 上傳整合：直接於任務檢查器觸發既有的 Google Apps Script 上傳流程，上傳完成後自動掛載回該任務附件清單。
   - `web/src/components/OverviewView.tsx`：頂部收斂為「我的今日焦點（My Focus）」行動清單，雙圖表與 Audit Feed 改為可折疊區塊，降低首屏資訊過載。
   - `web/src/components/ScheduleGantt.tsx`：支援安全微調階段起訖日期（含影響提醒與 Audit Log），以及點選階段內任務直開右側 `TaskInspector`。

3. **工程技術債與安全性修補（`TASK-004`，對應 `ISSUE-001`、`ISSUE-002`）**
   - 修補 `web/src/data/supabaseRepository.ts` 樂觀鎖、RLS 寫入權限（`advisor` 審查回饋 / `member` 已讀確認）與 `web/src/data/presenceAdapter.ts` 共用登入 Session Client。
   - 完成 Vite 路由級 `React.lazy` + `Suspense` 與 `manualChunks` 拆包、Realtime 單表增量更新與 `web/src/components/ModalShell.tsx` 鍵盤無障礙（`Escape`、backdrop 點擊、Focus Trap）。

4. **視覺減法與品牌識別精修（`TASK-005`）**
   - 解決 Topbar 過載與卡片「膠囊標籤氾濫（Pill Fatigue）」：Topbar 僅保留高頻核心動作（搜尋、通知、在線頭像、主新增按鈕），其餘收進使用者頭像下拉選單；卡片保留 1 個主狀態色塊＋純文字元資料。
   - 設計並導入《腦中的小怪獸製造所》極簡單色幾何線條品牌徽章（登入頁、側邊欄與空狀態），嚴守全站零 Emoji 原則。
   - 拉開 H1 / H2 / 正文字級與留白層級，並重整 `TaskInspector` 表單分組（基本資訊 / 執行進度 / 依賴與附件 / 留言討論）。

### 可選（Nice to have）

- 補齊自動化瀏覽器 E2E 檢核與 CI workflow 品質把關（配合 `TASK-002`）。

### 不做（Out of scope）

- **外部群組推播整合（LINE Messaging API / Discord Webhook）**：經使用者於 2026-11-27 確認暫緩放棄，不納入本階段開發範圍。
- 不改動 `ADR-001` 所確立的「GitHub Pages + Supabase Live Mode + 離線 Demo Mode」雙模式架構。
- 不實作會破壞軟刪除歸檔規則的硬刪除（Hard Delete）功能。

## 4. 介面 / API

### 統一 AI 批次發佈包（`PublishBundlePayload`）

```json
{
  "bundle_title": "第 12 週進度檢核與老師建議",
  "source": "antigravity",
  "announcements": [
    { "title": "公告標題", "body": "內容", "pinned": false }
  ],
  "meeting_notes": [
    {
      "title": "會議標題",
      "meeting_date": "2026-11-27",
      "summary": "摘要",
      "action_items": ["待辦一"]
    }
  ],
  "tasks": [
    {
      "title": "任務標題",
      "phase_code": "P2",
      "assignee_email": "member@example.com",
      "priority": "high",
      "due_date": "2026-12-03"
    }
  ],
  "phase_updates": [
    { "phase_code": "P2", "progress_pct": 65, "status": "active" }
  ],
  "discussions": [
    { "title": "議題標題", "body": "內容", "phase_code": "P2" }
  ],
  "resources": [
    { "title": "資源名稱", "url": "https://drive.google.com/...", "category": "reference" }
  ]
}
```

- **錯誤處理**：任一欄位驗證失敗（缺必要欄位、無效 `phase_code` 或不合法 URL）時整包拒絕寫入並回傳明細錯誤；Live Mode 以既有權限／Service Role 寫入，Demo Mode 寫入本地狀態並保留完整 undo/audit 紀錄。

## 5. 驗收標準

- [ ] `scripts/publish_bundle.mjs` 與網頁端「AI 批次發佈匯入台」皆通過離線單元測試，單一包可正確寫入多類型資料與 `audit_logs`。
- [ ] `TaskInspector` 可直接修改任務標題、說明、截止日與附件連結，且同步觸發雙向聯動與 `ISSUE-001` 修復後的樂觀鎖保護。
- [ ] `OverviewView` 具備「我的今日焦點」與可折疊分析區塊；`ScheduleGantt` 可微調階段日期並直開任務檢查器。
- [ ] `ISSUE-001` 與 `ISSUE-002` 全數修復並將狀態更新為 `resolved`，Vite build 單一入口 chunk 低於 500 kB 門檻（無 chunk warning）。
- [ ] Topbar 與卡片完成視覺減法重構，全站導入小怪獸極簡幾何品牌徽章且通過 `taste_auditor.py` 與 `agentctl.py check` 零錯誤。
- [ ] 執行 `node --test`、`pnpm run typecheck`、`pnpm run build`、`python3 scripts/agentctl.py check` 全部通過。

## 6. 未決問題

- 無未決項目（外部群組推播已確認暫緩，本規格鎖定進入實作）。

## 相關文件

- [ADR-005](../adr/005-line-discord-push-deferred.md)
