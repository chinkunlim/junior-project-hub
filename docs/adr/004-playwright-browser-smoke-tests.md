# ADR-004：以 Playwright 執行瀏覽器 smoke 測試（Demo 模式、桌機＋手機）

- **狀態**：Accepted <!-- Proposed | Accepted | Superseded by ADR-NNN -->
- **日期**：2026-12-01
- **Agent**：`claude-code`
- **任務**：`-`

## 1. 背景與問題

原本只有 Node 單元測試，畫面行為（切頁捲動、Modal 鍵盤、手機溢出、主控台錯誤）全靠人工點擊，審計報告多次列為缺口。

## 2. 評估過的方案

| 方案 | 優點 | 缺點 |
|---|---|---|
| A：Playwright（採用） | 官方支援多視口、trace、CI 一行安裝；pnpm 管理 | 瀏覽器約 250 MB |
| B：只靠人工在 Claude/Antigravity 瀏覽器點擊驗證 | 不需新依賴 | 無法在 CI 重複執行，回歸無法自動抓到 |

## 3. 決策與理由

新增 @playwright/test 與 e2e/smoke.spec.ts，在 Demo 模式（清空 Supabase 環境變數）啟動 Vite，跑 desktop 與 Pixel 7 兩個 project；瀏覽器安裝在 node_modules（PLAYWRIGHT_BROWSERS_PATH=0）以免污染主機；使用 channel chromium（完整 Chromium 新 headless），因 headless-shell 在新版 macOS 不會產生畫面幀。CI 在 build 後執行。

## 4. 影響與代價

本機首次需執行 PLAYWRIGHT_BROWSERS_PATH=0 pnpm exec playwright install chromium（約 250 MB，存在 node_modules）；CI 時間增加約 1 分鐘；不觸及 Live 資料。
