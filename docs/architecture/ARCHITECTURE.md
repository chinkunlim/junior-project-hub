# 系統架構 (Architecture)

> 手動維護本檔的「系統概覽」；以下報告由工具自動產生，請勿手動修改。

| 文件 | 內容 | 產生方式 |
|---|---|---|
| [`PROJECT_TREE.md`](PROJECT_TREE.md) | 完整目錄樹 | `agentctl sync` / 每次 commit |
| `GRAPH_REPORT.md` | 模組依賴圖、分層檢查、函式大小 | 需要時 `agentctl graph`（不進 git） |
| `AGENT_AUDIT_REPORT.md` | 各 Agent 的 commit 與任務 | 需要時 `agentctl audit`（不進 git） |

## 系統概覽

**junior-project-hub（《腦中的小怪獸製造所》）** 採雙模式架構（[`ADR-001`](../adr/001-dual-mode-ghpages-supabase.md)）：支援零外部憑證即可完整體驗的瀏覽器 `localStorage` **Demo Mode**，以及串接遠端 PostgreSQL + Realtime + Auth 的 **Supabase Live Mode**。

- **前端介面層（`web/src/ui/`）**：Vite 8 + React 19 + TypeScript（採路由級 `React.lazy` + Rolldown `codeSplitting.groups` 依優先序拆出 vendor-react／vendor-supabase／vendor-charts；Recharts 與 PDF.js 皆延遲載入、Google Fonts 依目前風格動態載入，見 ISSUE-005），涵蓋總覽（My Focus / Onboarding / 圖表 / 路線圖）、任務看板與檢查器、全期甘特圖與日程、會議討論公告（含 AI 批次發佈匯入台）、Drive 資源庫、Audit Log、Admin 設定與封存保險箱、個人化外觀。
- **資料存取與即時同步層（`web/src/adapters/`）**：透過 `HubRepository` 介面統一封裝 `DemoRepository` 與 `SupabaseRepository`，支援單表增量刷新、樂觀鎖（`expected_updated_at`）、即時在線 Presence 與同編衝突提示、資源引用與筆記（`resource_annotations`，見 ADR-002），以及 `gas/DriveBridge.gs` 雲端檔案列表／安全上傳／PDF 代理預覽（`action=preview`，15 MB 限制與檔名淨化，搭配 `PdfQuoteViewer` PDF.js 選字引用模式與 `ResourceNotesPanel` 筆記欄）。
- **領域與安全規則層（`web/src/domain/`）**：零 I/O 純函式模組，統一管理動態 14 項權限矩陣、軟刪除歸檔過濾、HTTP/HTTPS 安全連結防呆（`assertSafeHttpUrl`）、個人通知計算、全域搜尋、AI 組合包驗證與模板生成、日報/週報 Markdown 與 `.ics` 匯出。
- **資料庫與自動化層（`supabase/`、`scripts/`）**：Supabase 採 Email 白名單 RLS、不可竄改 `audit_logs` trigger、`SECURITY DEFINER` RPC（`006_rls_rpc_and_locks.sql`、`007_atomic_bundle_rpc.sql`），並搭配 CLI 發佈工具 `scripts/publish_meeting.mjs` 與 `scripts/publish_bundle.mjs`。

### 即時同步（Live Mode，ISSUE-007）

- Supabase Realtime `postgres_changes` 監聽 11 張協作表（`012_realtime_publication.sql`）；事件帶完整資料列，由 `web/src/adapters/realtimeMerge.ts` 直接合併進畫面並維持各表排序，**不再重抓**。`phases`／`phase_checklists` 因需組合成巢狀 `Phase` 才改為單表重抓。
- 無法逐列合併的變更以 Set 累積（400 ms debounce，不會只留最後一張表），每張表有自己的單表 patcher（`supabaseLoader.ts`），不再退回重抓全部表。
- `useHubApp` 的 `patchDataset` 以最新 dataset ref 為基底，只合併 `pickChangedCollections` 算出的差異，重疊的刷新不會互相覆蓋。
- `email_outbox`／`weekly_reports` 只在第一次進 Admin 頁時載入（`admin_extras`）。

### 權限邊界（ISSUE-008、ISSUE-009、ADR-003）

| 入口 | 誰可以用 | 怎麼保證 |
|---|---|---|
| 資料表（PostgREST） | 白名單啟用成員 | RLS（`is_whitelisted_user()`／`has_permission()`）；anon 角色沒有任何資料表權限 |
| 團隊聊天 | 白名單成員，且私人房間限房間成員 | 訊息只寫入 `chat_messages`，經 RLS 過濾的 `postgres_changes` 送達（不走 broadcast）；`013_chat_presence_privacy.sql` |
| 在線成員 Presence | 白名單成員 | `private: true` channel＋`realtime.messages` RLS |
| Edge Functions（寄信、到期掃描） | 白名單成員 JWT，或排程用 service key | `supabase/functions/_shared/callerAuth.ts`：anon key 一律 401；service key 以 Auth admin API 驗證；收件人限白名單；`check-due-reminders` 另需 `settings.manage` |
| GAS Drive Bridge | 持有 `BRIDGE_TOKEN` 的網頁 | 未設定 token 一律拒絕；預覽只限 `FOLDER_ID` 樹內檔案 |

### 測試與部署工具

- `node --test`：領域、adapter、SQL 契約、Edge Function 守門、GAS 守門（離線）。
- `pnpm run test:e2e`：Playwright 瀏覽器 smoke 測試（Demo 模式，桌機＋手機，ADR-004）；CI 每次 push 都跑。
- 專案內 CLI：`pnpm exec supabase db push --remote`（migration）、`pnpm exec supabase functions deploy <name> --use-api --remote`（Edge Functions）、`pnpm run gas:deploy`（GAS，網址不變）。
- 原始碼 repo：公開的 `chinkunlim/junior-project-hub`（2026-12-03 起為匿名化後的乾淨歷史）；含真實名單的舊歷史只在私人封存 `junior-project-hub-archive`（ADR-006）。

## 分層

見 `.agents/project.toml` 的 `[architecture] layers` 與 [`ARCHITECTURE_RULES.md`](../standards/ARCHITECTURE_RULES.md)。
