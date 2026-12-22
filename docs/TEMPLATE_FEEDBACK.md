# 給專案模板的改進建議 (TEMPLATE_FEEDBACK)

> 使用者提出「以後每個專案都要這樣」的規則或習慣時，Agent 記在這裡（不直接改模板）。
> 使用者之後決定是否把它更新到專案模板（`01 project_template`），讓所有新專案都有。
>
> - 每條建議一列；**狀態**只用：`待決定`（新建議）、`已採用`（母版已更新）、`不採用`。
> - 使用者在母版執行 `python3 scripts/collect_feedback.py`，會一次列出所有專案中「待決定」的建議。

| 日期 | 建議 | 來源（對話 / 任務） | 狀態 |
|---|---|---|---|
| 2026-12-01 | 母版 AGENTS.md 新增核心規則 16 時沒有提升 FRAMEWORK_VERSION（仍是 3.6.0），`agentctl update` 只能以「規則漂移」提示、無法自動同步；建議新增/修改核心規則時一併升版，或讓 update 自動補上缺少的規則編號。 | junior-project-hub 合規檢查 | 已整合（移至 01 project_template SPEC-003 R1.7：版本一律經 finish --tag 升版；自動補核心規則不採用，AGENTS.md 由專案維護，以漂移提示讓使用者決定） |
| 2026-12-01 | code-review-guard 沒有抓到缺少 JSDoc 的 TS 匯出函式（`demoCollabActions.ts` 的 `applyManagePhaseChecklist`，多行參數簽章）；另外把單行 `const f = (): T => ...` 箭頭函式的長度誤算到下一個函式為止。建議修正 TS 函式偵測。 | junior-project-hub 合規檢查 | 已採用（01 project_template v3.7.0：code-review-guard 讀取多行簽章、無大括號的箭頭函式到分號為止；tests/test_feedback_junior_hub.py） |
| 2026-12-01 | `[Surgical]` 刪除註解檢查只看 `git diff HEAD`，把「搬到新檔案（尚未 track）」的註解算成刪除；建議同時計入新增檔案的註解（或 `git add -N` 後比較淨值）。 | junior-project-hub 合規檢查 | 已採用（01 project_template SPEC-003 階段 0 R1.5：搬到新檔案的註解不算刪除） |
| 2026-12-03 | 公開 repo 的專案需要個資防呆：母版加入「掃描所有 git 追蹤檔的學號／身分證／電話等 pattern」的測試（本專案範例：`test/noPersonalData.test.mjs`），並在建立 seed／測試資料時預設用 `example.edu` 假名單。只搜尋已知名單會漏掉（ISSUE-010）。 | junior-project-hub ISSUE-010 | 已採用（01 project_template SPEC-003 階段 2 推送前個資掃描；v3.7.0 加 example.edu 安全網域與學號規則寫法 RULE-SEC-033） |
| 2026-12-03 | 外部 CLI（Supabase、clasp）若沒有 PyPI 版本，`uv` 無法安裝；母版 `ENVIRONMENT_AND_DEPENDENCIES.md` 可明列「npm-only CLI 一律 `pnpm add -D` 專案內安裝、`pnpm exec` 執行」作為 uv 的對應做法。 | junior-project-hub 部署 | 已採用（01 project_template v3.7.0：ENVIRONMENT_AND_DEPENDENCIES.md 規定 npm-only CLI 用 pnpm add -D／pnpm exec） |
