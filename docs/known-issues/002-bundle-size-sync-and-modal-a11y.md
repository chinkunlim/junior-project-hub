# ISSUE-002：單一 JS Bundle 過大、Realtime 全表重抓與 Modal 鍵盤無障礙缺口

- **狀態**：🟢 已根治 (Resolved)
- **發現日期**：2026-11-27
- **Agent**：`antigravity`
- **任務**：`TASK-004`

## 1. 現象

Vite 建置單一 JS chunk 達 `1,152.20 kB`（gzip `324.63 kB`）並出現超過 500 kB 警告；`useLiveSync` 每次收到 Realtime 事件便重抓全部 19 張表；`web/src/components/ModalShell.tsx` 缺少 `Escape` 關閉、背景遮罩點擊關閉與 Focus Trap 鍵盤無障礙支援。

- **錯誤訊息**：執行 `pnpm run build` 輸出 `(!) Some chunks are larger than 500 kB after minification.`（`dist/assets/index-BMJ_pYxd.js 1,152.20 kB`）。
- **重現步驟**：
  1. 執行 `pnpm run build`，觀察輸出 chunk 體積警告。
  2. 在 Live Mode 開啟網路面板，觀察任一資料變動時同時發出整包資料查詢。
  3. 開啟任一彈窗後按下 `Esc` 鍵或持續按 `Tab` 鍵，發現無法透過 `Esc` 關閉且焦點會移出彈窗至背後頁面。
- **影響範圍**：首次進入頁面載入效能（尤其行動網路環境）、高頻多人協作時的資料庫查詢負載、所有彈窗元件的鍵盤與螢幕閱讀器無障礙體驗。

## 2. 根本原因

1. 8 個主要頁面（含 `recharts` 圖表與 `@supabase/supabase-js`）皆以靜態 `import` 匯入主進入點，且 `vite.config.ts` 未設定 `manualChunks` 拆分大型第三方套件。
2. Live Sync 採簡化的全量刷新策略（`fetchAllSupabaseTables`），尚未依 Realtime `postgres_changes` payload 的 `table` 名稱做單表或局部增量合併。
3. `ModalShell.tsx` 目前只提供固定版面外框與按鈕事件，未綁定 `keydown` `Escape` 監聽、`aria-modal` 焦點循環管理與背景點擊處理。

## 3. 修正或規避方式

- 於 `web/src/App.tsx` 將 8 個分頁改為 `React.lazy` + `Suspense` 路由拆包，並在 `vite.config.ts` 設定 `manualChunks` 拆分 `vendor-charts`、`vendor-supabase`、`vendor-react`（`Refs: ISSUE-002`）。
- 在 `web/src/adapters/supabaseLoader.ts`、`web/src/adapters/supabaseCollabHelpers.ts` 與 `web/src/ui/hooks/useHubApp.ts` 實作 `fetchSingleSupabaseTable` 與傳表名通知，讓 Realtime 變更只增量刷新對應資料表（`Refs: ISSUE-002`）。
- 在 `web/src/ui/components/UiStates.tsx`（`ModalShell`）加入 `useModalAccessibility`，支援 `Escape` 關閉、點擊 backdrop 遮罩關閉、初始焦點與 `Tab` Focus Trap（`Refs: ISSUE-002`）。

## 4. 防回歸

- 已於 `test/issueFixes.test.mjs` 新增 `ISSUE-002: fetchSingleSupabaseTable refreshes only changed table without re-fetching all 19 tables`，並透過 `pnpm run build` 驗證無 >500 kB chunk 警告。
