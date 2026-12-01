# ISSUE-008：後端入口權限過寬：Edge Functions 未驗證呼叫者、GAS 橋接器可預覽專題資料夾外檔案、聊天與在線狀態未限白名單

- **狀態**：🟡 已規避 (Mitigated)
- **發現日期**：2026-12-01
- **Agent**：`claude-code`
- **任務**：`-`

## 1. 現象

多角色審核（2026-12-01）發現：send-notification / check-due-reminders 只要有公開 anon key 即可呼叫，且收件人與內容由呼叫端決定；DriveBridge.gs 的 BRIDGE_TOKEN 為選填且預覽不檢查檔案位置；聊天訊息經公開 broadcast 頻道傳送、預設金鑰寫在公開程式碼中，全體聊天室與在線狀態只要求登入、未檢查白名單。

- **錯誤訊息**：無（功能正常運作，屬權限設計缺口，由程式審查發現）。
- **重現步驟**：以網站公開的 anon key 直接呼叫 Edge Function；或在知道 GAS 網址時以任意 fileId 呼叫 preview；或以非白名單帳號訂閱聊天 / presence 頻道。（細節不在公開 repo 描述。）
- **影響範圍**：Live Mode 的寄信功能、Google Drive 橋接器、團隊聊天與在線狀態。**狀態為 mitigated：程式已修正，需使用者重新部署 Edge Functions、GAS、執行 migration 013 後才生效（TASK-008）。**

## 2. 根本原因

Edge Functions 以 service role 執行卻沒有自行驗證呼叫者（Supabase 的 verify_jwt 會放行 anon key）；GAS 以部署者身分執行，任何 fileId 都能 getFileById；聊天以 broadcast 傳遞內容而非經 RLS 的資料列，008 的 SELECT policy 只比對 email 不檢查 is_whitelisted_user()。

## 3. 修正或規避方式

新增 supabase/functions/_shared/callerAuth.ts：只接受 service role（排程）或白名單啟用成員的 JWT，check-due-reminders 另需 settings.manage，收件人限白名單、成員只能寄範本內容、錯誤訊息不外洩；DriveBridge.gs 未設定 16 字元以上 BRIDGE_TOKEN 一律拒絕，預覽限 FOLDER_ID 樹內；聊天改由 RLS 過濾的 postgres_changes 傳遞、不再 broadcast，presence 改 private channel；migration 013 讓聊天 SELECT 與 presence（realtime.messages）都要求 is_whitelisted_user()；聊天介面不再宣稱預設即端對端加密。（相關程式碼註解加 `Refs: ISSUE-008`）

## 4. 防回歸

test/edgeFunctionAuth.test.mjs、test/driveBridgeGas.test.mjs、test/chatAndAvatars.test.mjs（不得 broadcast、presence private）、test/supabaseSqlContract.test.js（013）；PROJECT_RULES §2 新增後端入口規則。
