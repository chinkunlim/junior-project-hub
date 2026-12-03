# ISSUE-010：第一次匿名化漏掉 4 個學生 email：只搜尋已知名單，沒有用學號格式比對

- **狀態**：🟢 已根治 (Resolved)
- **發現日期**：2026-12-03
- **Agent**：`claude-code`
- **任務**：`-`

## 1. 現象

改寫歷史前的廣義掃描發現 4 個學號格式的 @gms.ndhu.edu.tw 學生 email 仍在 web/src/domain/avatars.ts 與 test/chatAndAvatars.test.mjs（也在當時上線的網頁中）。

- **錯誤訊息**：無；由改寫歷史前的廣義掃描（`[0-9A-Z]{9}@gms\.ndhu`）發現。
- **重現步驟**：在 2026-12-01 匿名化後的版本執行 `git grep -E '[0-9A-Z]{9}@gms\.ndhu'`。
- **影響範圍**：公開 repo 與當時上線網頁的 JS 中含 4 個學生 email（已移除；舊歷史只在私人封存 repo）。

## 2. 根本原因

2026-12-01 的匿名化只用 seed 中 6 位成員的姓名／學號清單做 grep，avatars.ts 的預設頭像對照另有 4 個不在名單中的學號 email。

## 3. 修正或規避方式

以 demo.alt3～6@example.edu 取代（目前檔案與全部歷史）；新增 test/noPersonalData.test.mjs，以學號格式與 @gms.ndhu 學生信箱 pattern 掃描所有 git 追蹤檔，任何命中即失敗。（相關程式碼註解加 `Refs: ISSUE-010`）

## 4. 防回歸

test/noPersonalData.test.mjs 在 node --test 與 CI 每次執行；PROJECT_RULES §4 禁止提交真實個資。
