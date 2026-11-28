# ISSUE-005：手機首次開啟很慢：字型 CSS 阻塞與大型套件進入首屏

- **狀態**：🟢 已根治 (Resolved)
- **發現日期**：2026-11-28
- **Agent**：`Claude Code`
- **任務**：`-`

## 1. 現象

電腦開網站很快，手機（行動網路、較弱 CPU）開啟明顯很慢，白畫面時間長；進入資源頁也慢。

- **錯誤訊息**：無（效能問題）。
- **重現步驟**：在 iPhone／iPad 第一次開啟 GitHub Pages 網站或資源頁。
- **影響範圍**：`web/index.html`、`vite.config.ts`、`web/src/ui/hooks/useHubApp.ts`、`web/src/App.tsx`、`web/src/ui/views/overview/OverviewView.tsx`、`web/src/ui/views/resources/PdfQuoteViewer.tsx`。

## 2. 根本原因

1. `index.html` 在 `<head>` 用阻塞式 `<link>` 一次載入 13 個 Google Fonts 家族（含 6 個中文字型），以 iPhone Safari UA 實測該 CSS 有 **1,519,866 bytes、1,383 個 `@font-face`**，必須下載並解析完畢才會開始繪製畫面。
2. Vite 8（Rolldown）的 `manualChunks` 相容層會把群組匹配套件的**相依套件一起收進同一群組**，`react`／`react-dom` 因此被併入 `vendor-charts`，使 ~460 KB 的圖表 chunk 被 `modulepreload` 到每次首屏。
3. `OverviewView` 靜態 import `OverviewCharts`（Recharts），即使統計圖表預設收合也會下載。
4. `pdfjs-dist` 與 `pdf_viewer.css` 被打包進 `ResourcesView`（455 KB JS + 225 KB CSS），即使預設只用 Google 原生預覽。
5. 登入後 200 ms 就預抓所有 view chunk（含上述 PDF.js），與首屏搶頻寬。

## 3. 修正或規避方式

1. `domain/fonts.ts` 新增 `requiredFontFamilies`／`buildGoogleFontsHref`，`useHubApp.applyThemeTokens` 以 `syncGoogleFontsLink` 只動態載入目前風格與使用者選擇的字型（預設 flow 風格 CSS 降為約 630 KB，且不再阻塞首屏）；`index.html` 只保留 preconnect。
2. `vite.config.ts` 改用 Rolldown `codeSplitting.groups` 並以 `priority` 讓 `vendor-react` 先認領 React；`vendor-charts` 不再出現在首屏 preload。
3. `OverviewCharts` 改 `React.lazy`，展開統計圖表時才載入。
4. PDF.js 拆到 `PdfJsQuotePane.tsx` 並 lazy 載入；`ResourcesView` chunk 由 455 KB 降至 17 KB。
5. `schedulePrefetchViews` 改用 `requestIdleCallback`，且在 Save-Data 或 2G／3G 連線時不預抓。

## 4. 防回歸

- `test/googleFonts.test.mjs`：`requiredFontFamilies` 只回傳目前風格字型與 mono、使用者選擇優先、`buildGoogleFontsHref` 產生正確 css2 URL。
- 建置後檢查：`dist/index.html` 的 `modulepreload` 不應包含 `vendor-charts`。
