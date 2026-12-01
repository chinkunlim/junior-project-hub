# ADR-005：外部群組推播（LINE Messaging API / Discord Webhook）暫緩

- **狀態**：Accepted <!-- Proposed | Accepted | Superseded by ADR-NNN -->
- **日期**：2026-12-01
- **Agent**：`claude-code`
- **任務**：`-`

## 1. 背景與問題

審計報告 §4 討論過推播到 LINE 群組或 Discord；LINE Notify 已於 2025/03/31 停止服務。

## 2. 評估過的方案

| 方案 | 優點 | 缺點 |
|---|---|---|
| A：暫緩，只用站內通知＋Email（採用） | 無額外金鑰與額度管理 | 組員需主動開網站或收信 |
| B：Discord Webhook／LINE Messaging API 推播 | 通知更即時 | LINE 有則數計費；要管理 Bot 金鑰；有資訊轟炸風險 |

## 3. 決策與理由

使用者確認先不做（SPEC-002 Out of scope）。日後若啟用：預設靜音、每日摘要一則、重大事件手動勾選推播；優先 Discord Webhook（免費、無則數限制），LINE 需官方帳號且依群組人數×次數計費。

## 4. 影響與代價

通知目前只有站內通知中心與 Email；不需管理額外 Bot 金鑰。
