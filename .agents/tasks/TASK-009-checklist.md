# TASK-009 待處理事項 — 2026-12 多角色審核後的後續工作

- **狀態**：`open`
- **負責 Agent**：`-`（標 👤 的需使用者本人操作；其餘 Agent 可接手）
- **建立日期**：`2026-12-03`
- **相關**：TASK-007（兩帳號即時同步實測）、TASK-008（Resend 金鑰，選用）、[`MULTI_ROLE_AUDIT_REPORT.md`](../../docs/design/MULTI_ROLE_AUDIT_REPORT.md) 的「★ 2026-12-01 重驗狀態」表

> 所有 Agent 開工時：先看 TASK-007／008 是否已由使用者完成（使用者預計 2026-12-03 晚上處理），再從下表挑選。

## 1. 建議盡快（低成本）

| # | 事項 | 誰 | 怎麼做／完成標準 |
|---|---|---|---|
| 1 | 收工並推送 | Agent | ✅ 2026-12-03 本次收工已完成 |
| 2 | 其他電腦／Antigravity 的環境 | 👤＋Agent | ✅ 本機（2026-12-03）已驗證：無其他舊 clone、`git` 與 `origin/main`（`87e5e13`）一致、`pnpm install --frozen-lockfile` 最新、Playwright Chromium（`PLAYWRIGHT_BROWSERS_PATH=0`）就緒、`node --test` 88/88 & `pnpm run test:e2e` 10/10 通過、`supabase` 已登入連結、`~/.clasprc.json` 與 `.env` `GAS_DEPLOYMENT_ID` 均已就緒。（若您還有**其他台電腦**或**其他資料夾**有舊 clone，仍需手動刪除並重新 `git clone`） |

## 2. 真機／Live 實測（可與 TASK-007 一起做）

| # | 事項 | 誰 | 完成標準 |
|---|---|---|---|
| 3 | 指導老師路徑 | 👤 | Magic Link 登入 → 審閱階段／會議紀錄 → 回饋出現在時間軸與週報 |
| 4 | iPhone／iPad | 👤 | ✅ 2026-12-03 使用者實機確認 OK（PDF 選字引用＋筆記、浮動操作列不跳動、Apple Pencil 畫布、看板拖曳把手） |
| 5 | 平板版面與主題 | 👤 或 Agent（瀏覽器） | ✅ 2026-12-03 瀏覽器實測＋修正完成：`820×1024` 全 8 頁 0px 水平溢出、Admin `.seg` 分頁於平板自動換行不裁切；修正 `web/tokens.css`（`forest`／`clay`／`paper` 日暗對比度 + `color-scheme: light/dark`）與 `web/styles.css`（`.chat-fab-badge` 改用 `var(--primary-ink)`），並通過 `pnpm run build`、`node --test`（88/88）、`pnpm run test:e2e`（10/10）、`agentctl check` 與瀏覽器複驗 |

## 3. 需使用者決定（功能／設計／效能，非 bug）

| # | 事項 | 說明 |
|---|---|---|
| 6 | 未實作功能 | 學期範本複製；會議精靈逐條指派；AI 表單精靈「每張任務各自負責人／截止日」（目前整批共用）。要做須先寫規格（核心規則 16：SDD → BDD → TDD） |
| 7 | 設計後續 | ✅ 2026-12-03 完成並三視口實測：`TaskKanban`/`TaskTable` 膠囊減法與純文字元資料、`DiscussionsPanel` 狀態中文化、`.h2` 字級拉開、`TaskInspector` 四大區塊節奏（去 `.subcard` 套娃）、`EmptyState` 統一 `MonsterMark` 徽章、手機底部 Dock 2 字標籤＋`ResizeObserver` 指標復原；`pnpm run build`、`node --test`（89/89）、`pnpm run test:e2e`（10/10）、`agentctl check` 與瀏覽器三視口驗證通過 |
| 8 | 效能小項 | 依模式只載入 Demo 或 Live 資料層（主程式約省 10 KB gzip）；`select("*")` 改為只抓需要欄位 |

## 4. 專案外

| # | 事項 | 說明 |
|---|---|---|
| 9 | 母版建議 | [`docs/TEMPLATE_FEEDBACK.md`](../../docs/TEMPLATE_FEEDBACK.md) 有 7 條「待決定」，由使用者決定是否更新 `01 project_template` |

## 5. 實證回報格式

- **已證實 (Verified)**：有實機 log 或比對輸出作證
- **推測 (Inferred)**：尚未實測的推論（嚴禁寫成已修復）
- **錯誤 (Failed)**：失敗現象與完整錯誤訊息

## 6. 不可修改之使用者決定

- 公開 repo 不得含真實個資（PROJECT_RULES §4、`test/noPersonalData.test.mjs`）。
- 不從舊 clone 推送（ADR-006）。
