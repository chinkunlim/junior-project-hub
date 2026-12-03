# 需求與規格 (Specs)

一個功能一份規格，先寫規格再實作；實作時在任務卡與 commit 中引用規格檔名。

- 新增：複製 [`_TEMPLATE.md`](_TEMPLATE.md) 為 `NNN-<slug>.md`（例如 `001-login-api.md`），並在下表加一列。

> 命名規則：`_TEMPLATE.md` 是新增紀錄時要照著寫的範本；紀錄檔命名為 `NNN-<slug>.md`。整個專案只有根目錄一份 `README.md`。

## 規格清單

| 規格 | 狀態 | 說明 |
|---|---|---|
| [`001-junior-project-hub-design.md`](001-junior-project-hub-design.md) | Approved | 大三專案協作中心系統設計規格（NotebookLM Studio 風格、階段甘特圖與細項標註完成者、Google Drive GAS 清單串接＋GitHub、留言與討論區、日報/週報勾選自動化、防竄改 Audit Log 與真實專題數據 `seed/project-seed.json`） |
| [`002-post-audit-enhancements.md`](002-post-audit-enhancements.md) | In Verification | 全面體檢優化規格（AI 全類型批次發佈管線、任務與甘特圖編修強化、我的今日焦點收斂、平面設計質感重做與全項重驗見 `docs/design/MULTI_ROLE_AUDIT_REPORT.md`） |
| [`003-whitelist-signup-and-password-reset.md`](003-whitelist-signup-and-password-reset.md) | Approved | 白名單帳號註冊（設定密碼）、忘記／重設密碼連結寄送與 `PASSWORD_RECOVERY` 新密碼設定流程 |
| [`004-auto-drive-resource-sync.md`](004-auto-drive-resource-sync.md) | Approved | Google Drive 資源依 File ID 自動去重、改名／更新同步、移除封存與自動背景更新 |
