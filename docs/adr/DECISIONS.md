# 架構決策 (Architecture Decision Records)

記錄「為什麼這樣設計」：每個重要的架構取捨一個檔案，之後的人（或 Agent）不用再猜。

- 新增：`python3 .agents/skills/adr-issue-tracker/scripts/tracker_cli.py --add-adr <slug> --title "標題" --agent <名字>`
- 格式：[`_TEMPLATE.md`](_TEMPLATE.md)；在相關程式碼註解加 `Refs: ADR-NNN`。
- 決策被推翻時不要刪檔，把狀態改成 `Superseded by ADR-NNN`。

> 命名規則：`_TEMPLATE.md` 是新增紀錄時要照著寫的範本；紀錄檔命名為 `NNN-<slug>.md`。整個專案只有根目錄一份 `README.md`。

## 總表

| ADR | 標題 | 狀態 | 日期 | 相關程式 |
|---|---|---|---|---|
| [ADR-001](001-dual-mode-ghpages-supabase.md) | Dual-Mode Repository Architecture (GitHub Pages + Supabase + Demo Mode) | Accepted | 2026-11-27 | web/src/adapters/createRepository.ts、demoRepository.ts、supabaseRepository.ts |
| [ADR-002](002-quote-notes-replace-pdf-highlights.md) | 以引用＋筆記取代 PDF 劃記色塊 | Accepted | 2026-11-28 | 拿掉色塊，所有資源共用引用＋筆記欄，PDF 可選字引用 |
| [ADR-003](003-chat-via-rls-postgres-changes.md) | 聊天改以 RLS 過濾的 postgres_changes 傳遞，在線狀態改 private channel | Accepted | 2026-12-01 | chatAdapter.ts、presenceAdapter.ts、013_chat_presence_privacy.sql |
| [ADR-004](004-playwright-browser-smoke-tests.md) | 以 Playwright 執行瀏覽器 smoke 測試（Demo 模式、桌機＋手機） | Accepted | 2026-12-01 | playwright.config.ts、e2e/smoke.spec.ts、.github/workflows/ci.yml |
| [ADR-005](005-line-discord-push-deferred.md) | 外部群組推播（LINE Messaging API / Discord Webhook）暫緩 | Accepted | 2026-12-01 | （未實作，見 docs/design/MULTI_ROLE_AUDIT_REPORT.md §4） |
| [ADR-006](006-clean-public-repo-archive-old.md) | 公開 repo 改為匿名化的乾淨歷史，舊 repo 改名封存為私人 | Accepted | 2026-12-03 | GitHub repo 設定、`~/.config/junior-project-hub/*.bundle`（本機備份） |
