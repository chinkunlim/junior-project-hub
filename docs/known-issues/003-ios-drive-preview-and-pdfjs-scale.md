# ISSUE-003：iOS/iPadOS Google Drive 內嵌預覽第三方 Cookie 阻擋與 PDF.js TextLayer 縮放對齊

- **狀態**：🟢 已根治 (Resolved)
- **發現日期**：2026-11-28
- **Agent**：`Antigravity`
- **任務**：`-`

## 1. 現象

iPad / iPhone Chrome 開啟 Google Drive 受限 PDF 內嵌預覽時顯示「無法存取你的 Google 帳戶」，且初版 PDF.js 文字選取與 Highlight 框偏移文字。

- **錯誤訊息**：`無法存取你的 Google 帳戶 — 目前無法存取這項內容。請嘗試登入你的 Google 帳戶或允許使用 Cookie，以便繼續操作。`；另外 GAS 舊版部署曾回傳 `{ files: [...] }` 觸發 `GAS 未回傳預覽檔案內容`。
- **重現步驟**：在 iPad / iPhone Chrome 開啟非公開權限的 Google Drive PDF `<iframe>` 預覽；或在未設定 `--total-scale-factor` 的 `pdfjs-dist` v6 `TextLayer` 中反白選取文字。
- **影響範圍**：`gas/DriveBridge.gs`、`web/src/adapters/driveBridge.ts`、`web/src/ui/views/resources/PdfPageCanvas.tsx`、`web/src/ui/views/resources/PdfQuoteViewer.tsx`（原 `PdfAnnotationViewer.tsx`，見 ADR-002）。

## 2. 根本原因

1. iOS / iPadOS 全瀏覽器皆使用 WebKit 核心，預設隔離跨網站 `<iframe>` 第三方 Cookie，且 `accounts.google.com` 禁止嵌入 `<iframe>`，導致受限 Drive 檔案在內嵌預覽時無法讀取或重驗 Google 登入狀態。
2. `pdfjs-dist` v6 `pdf_viewer.css` 使用 `--total-scale-factor` 計算 `.textLayer` 文字縮放；未同步設定 `viewport.scale` 時，文字層會與 `<canvas>` 畫面錯位。

## 3. 修正或規避方式

1. 於 `gas/DriveBridge.gs` 新增 `action=preview`（15 MB 上限），並在 `driveBridge.ts` 加入記憶體快取 `previewMemoryCache` 與 `fetchDriveFilePreview`，繞過 iOS 第三方 Cookie 限制。
2. 於 `PdfPageCanvas.tsx` 同步設定 `--total-scale-factor` 為 `viewport.scale` 並移除 `.pdf-text-layer` 透明度覆蓋；預設維持原生 Google Drive 預覽，並提供一鍵切換「PDF.js 劃記模式」與 Supabase `011_resource_annotations.sql` 持久化儲存。

## 4. 防回歸

- `test/pdfAnnotations.test.mjs`：`extractDriveFileId`、`normalizeQuoteText`、`buildQuoteNoteInput`、`buildAnnotationDigestMarkdown`、`DemoRepository` annotation CRUD、以及 `011_resource_annotations.sql` 非破壞性契約測試。

## 相關文件

- [SPEC-001](../specs/001-junior-project-hub-design.md)
