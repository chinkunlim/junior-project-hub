# ISSUE-009：排程呼叫 Edge Function 被拒（401）：執行環境的 SUPABASE_SERVICE_ROLE_KEY 與舊版 service_role JWT 字串不同

- **狀態**：🟢 已根治 (Resolved)
- **發現日期**：2026-12-03
- **Agent**：`claude-code`
- **任務**：`-`

## 1. 現象

設定 GitHub secret SUPABASE_SERVICE_ROLE_KEY 後手動觸發 daily-reminders，curl 收到 401；Supabase 日誌顯示請求已通過 gateway、函式有啟動，是 callerAuth 拒絕。

- **錯誤訊息**：GitHub Actions `curl: (22) The requested URL returned error: 401`；function_edge_logs `POST | 401 | .../functions/v1/check-due-reminders`（同時間有 function boot 紀錄，代表已進入函式）。
- **重現步驟**：設定 GitHub secret `SUPABASE_SERVICE_ROLE_KEY`（legacy service_role）後執行 `gh workflow run daily-reminders.yml`。
- **影響範圍**：只有排程（daily-reminders）；網頁上成員觸發的寄信與管理員掃描使用使用者 JWT，不受影響。

## 2. 根本原因

callerAuth 原本只用字串相等判斷是否為 service role；本專案函式執行環境內的 SUPABASE_SERVICE_ROLE_KEY 與 CLI api-keys 取得、存進 GitHub 的 legacy service_role JWT 不是同一個字串，於是排程被當成一般使用者，getUser 找不到 email 而回 401。

## 3. 修正或規避方式

authorizeCaller 新增 isServiceToken 驗證：token 宣稱 role=service_role（或為非 JWT 的新格式金鑰）時，以該 token 呼叫只有 service key 能用的 Auth admin API（/auth/v1/admin/users）確認，成功才視為排程；偽造或 anon token 仍回 401。重新部署兩個函式後 daily-reminders 回傳 ok:true。（相關程式碼註解加 `Refs: ISSUE-009`）

## 4. 防回歸

test/edgeFunctionAuth.test.mjs 新增：與 env 不同但經伺服器確認的 service token 會被接受、未確認的仍拒絕；部署後以 curl 確認 anon 仍 401。
