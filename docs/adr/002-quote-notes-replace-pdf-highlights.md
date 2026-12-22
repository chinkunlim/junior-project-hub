# ADR-002：以引用＋筆記取代 PDF 劃記色塊

- **狀態**：Accepted <!-- Proposed | Accepted | Superseded by ADR-NNN -->
- **日期**：2026-11-28
- **Agent**：`Claude Code`
- **任務**：`-`

## 1. 背景與問題

資源預覽原本只有 PDF 能劃記：用 PDF.js 顯示，選字後在文字上畫顏色色塊（`rects` 座標）。在手機和平板上有三個問題：

1. 色塊要和文字精準對齊，之前已經出過一次錯位 bug（ISSUE-003）。
2. iOS 拖曳選取把手時，`touchend` 不一定會觸發，所以選取範圍常常沒被記錄到。
3. Docs、Slides、Sheets 只能用 Google 原生 iframe 預覽，完全無法做筆記。

使用者已經把 Drive 檔案權限改成「知道連結的任何人可檢視」，原生預覽在手機和平板上都能正常顯示了。

## 2. 評估過的方案

| 方案 | 優點 | 缺點 |
|---|---|---|
| A. 保留色塊劃記，修好 iOS 選取 | 能在原文上直接看到重點 | 對齊和觸控邏輯複雜；Docs、Slides 還要另外透過 GAS 轉成 PDF |
| B. 只留筆記（頁碼＋內容） | 最簡單，所有檔案類型都能用，不需要 GAS | 筆記沒有綁在原文的某一段 |
| C. 引用＋筆記（B 加上「引用原文」欄位；PDF 可以選字自動帶入） | 所有檔案都能用（可手動貼上引用）；PDF 選字只需要存文字，不需要座標 | 原文上不會再顯示色塊 |

## 3. 決策與理由

選 **C**。使用者同意拿掉 highlight，保留筆記，並加上「選字 → 引用 → 寫筆記」的流程：

- 所有資源都預設用 Google 原生預覽，旁邊放共用的 `ResourceNotesPanel`（頁碼、引用、筆記）。
- PDF 可以切換到 PDF.js「選字引用模式」（透過 GAS 取檔）。程式用 debounce 處理過的 `selectionchange` 讀取選取範圍，再從 `data-page` 判斷頁碼，不依賴 `touchend`。按下「引用並寫筆記」後，引用框會自動填好。
- 沿用 `resource_annotations` 資料表，新筆記存成 `kind='note'`、`rects=[]`，**不需要新的 migration**。

## 4. 影響與代價

- 舊的 `kind='highlight'` 資料不會刪除，會當成「引用＋筆記」顯示，但原文上不再畫色塊。
- `UpdateResourceAnnotationInput` 新增 `quote`，引用文字可以編輯。現有的 RLS update policy 已經涵蓋這個欄位。
- 移除了 `normalizeClientRects`、`HIGHLIGHT_COLORS` 和色塊 CSS。如果之後要恢復色塊，資料表的 `color`、`rects` 欄位還在。
- iframe 是跨網域的，不能自動讀取選取的文字，所以 Docs、Slides、Sheets 只能手動複製貼上引用。

## 相關文件

- [SPEC-001](../specs/001-junior-project-hub-design.md)
