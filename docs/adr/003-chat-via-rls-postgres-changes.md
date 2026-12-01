# ADR-003：聊天改以 RLS 過濾的 postgres_changes 傳遞，在線狀態改 private channel

- **狀態**：Accepted <!-- Proposed | Accepted | Superseded by ADR-NNN -->
- **日期**：2026-12-01
- **Agent**：`claude-code`
- **任務**：`-`

## 1. 背景與問題

聊天原本以公開 Realtime broadcast 同時傳送訊息內容，任何持有 anon key 的人都能訂閱；預設加密金鑰在公開 repo 中，實際無保護效果。

## 2. 評估過的方案

| 方案 | 優點 | 缺點 |
|---|---|---|
| A：訊息寫入資料表，由 RLS 過濾的 postgres_changes 推送（採用） | 權限只有一個來源（RLS）；私訊不會被旁聽 | 寫入失敗即無法送達；需把聊天表加入 Realtime publication |
| B：保留 broadcast，改用 private channel＋realtime.messages policy 依房間授權 | 延遲最低 | 每個房間要一個 topic 與對應 policy，權限邏輯要在 SQL 與前端各維護一份 |

## 3. 決策與理由

訊息與房間只寫入 chat_messages / chat_rooms，由 Realtime postgres_changes 依 SELECT RLS 推送給有權限的成員；presence 使用 private channel，由 realtime.messages RLS 限白名單。保留可選的團隊暗號作為真正端對端加密選項，預設文案改為『伺服器權限保護』。

## 4. 影響與代價

訊息必須寫入資料庫成功才會送達他人（寫入失敗會記 log）；需先執行 migration 013 再部署網頁，否則 presence 無法加入 private channel；Demo 模式不受影響。
