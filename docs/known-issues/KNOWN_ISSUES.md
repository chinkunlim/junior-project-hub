# 已知問題 (Known Issues)

記錄「踩過的坑」：值得記住的 bug、外部服務的怪行為、環境問題，以及它們的根本原因與修正方式。
除錯時先查這裡：`grep -rn "關鍵字" docs/known-issues .agents/conversations`（後者只在本機）。

- 新增：`python3 .agents/skills/adr-issue-tracker/scripts/tracker_cli.py --add-issue <slug> --title "標題" --summary "錯誤訊息" --agent <名字>`
- 格式：[`_TEMPLATE.md`](_TEMPLATE.md)；在修正的程式碼註解加 `Refs: ISSUE-NNN`，並寫防回歸測試。
- 狀態：🔴 未解決 (open) → 🟡 已規避 (mitigated) → 🟢 已根治 (resolved)

> 命名規則：`_TEMPLATE.md` 是新增紀錄時要照著寫的範本；紀錄檔命名為 `NNN-<slug>.md`。整個專案只有根目錄一份 `README.md`。

## 總表

| ISSUE | 狀態 | 標題 | 現象 | 程式與測試 |
|---|---|---|---|---|
| [ISSUE-001](001-supabase-live-lock-rls-client.md) | 🟢 已根治 (Resolved) | Live Mode 樂觀鎖未接上、RLS 寫入權限風險與重複 Supabase Client | supabaseRepository.updateTask 忽略 expected_updated_at；advisor 回饋與 member 已讀更新在既有 rls.sql 下恐遭阻擋；presenceAdapter 另建獨立 Supabase client 未共用登入 Session。 | `supabaseCollabHelpers.ts`、`presenceAdapter.ts`、`006_rls_rpc_and_locks.sql`、`test/issueFixes.test.mjs` |
| [ISSUE-002](002-bundle-size-sync-and-modal-a11y.md) | 🟢 已根治 (Resolved) | 單一 JS Bundle 過大、Realtime 全表重抓與 Modal 鍵盤無障礙缺口 | Vite 建置單一 JS chunk 達 1,152 kB；useLiveSync 每次 Realtime 事件重抓全部 19 張表；ModalShell 缺少 Escape 關閉、遮罩點擊與 Focus Trap。 | `vite.config.ts`、`App.tsx`、`UiStates.tsx`、`supabaseLoader.ts`、`test/issueFixes.test.mjs` |
| [ISSUE-003](003-ios-drive-preview-and-pdfjs-scale.md) | 🟢 已根治 (Resolved) | iOS/iPadOS Google Drive 內嵌預覽第三方 Cookie 阻擋與 PDF.js TextLayer 縮放對齊 | iPad/iPhone Chrome 顯示「無法存取你的 Google 帳戶」且 PDF.js Highlight 偏移文字 | `DriveBridge.gs`、`driveBridge.ts`、`PdfPageCanvas.tsx`、`011_resource_annotations.sql`、`test/pdfAnnotations.test.mjs` |
| [ISSUE-004](004-note-draft-lost-on-save-failure.md) | 🟢 已根治 (Resolved) | 筆記寫入 Supabase 失敗時草稿被清空 | - | useHubApp.tryAction、actionResult.ts、ResourceNotesPanel.tsx |
| [ISSUE-005](005-slow-mobile-first-load.md) | 🟢 已根治 (Resolved) | 手機首次開啟很慢：字型 CSS 阻塞與大型套件進入首屏 | - | fonts.ts、vite.config.ts、OverviewView、PdfJsQuotePane、App.tsx |
| [ISSUE-006](006-setup-doc-skips-migrations.md) | 🟢 已根治 (Resolved) | Supabase 上線教學只執行 001_init，漏掉 002–011 增量 migration；schema 與 migration 雙份維護 | docs/SUPABASE_SETUP.md 指示新安裝只跑 001_init.sql 或 schema/rls/triggers/seed 四檔，照做會缺少 002–011 加入的欄位、RLS 與 RPC，Live Mode 部分功能（樂觀鎖、聊天、引用筆記等）會失敗。 | docs/SUPABASE_SETUP.md、test/supabaseSqlContract.test.js、supabase/migrations/ |
| [ISSUE-007](007-realtime-sync-gaps.md) | 🟢 已根治 (Resolved) | Live Mode 即時同步：資料表未加入 Realtime publication、debounce 只保留最後一張表、並行刷新互相覆蓋 | 其他組員新增或修改行程、會議紀錄、Drive 資源與引用筆記時不會即時出現；同時有兩張表變動時其中一張不刷新；連續操作時偶爾舊資料蓋掉剛刷新的資料，需要切換分頁才恢復。 | web/src/adapters/realtimeMerge.ts、web/src/adapters/supabaseLoader.ts、web/src/adapters/supabaseCollabHelpers.ts、web/src/ui/hooks/useHubApp.ts、supabase/migrations/012_realtime_publication.sql、test/realtimeSync.test.mjs |
| [ISSUE-008](008-backend-access-hardening.md) | 🟡 已規避 (Mitigated) | 後端入口權限過寬：Edge Functions 未驗證呼叫者、GAS 橋接器可預覽專題資料夾外檔案、聊天與在線狀態未限白名單 | 多角色審核（2026-12-01）發現：send-notification / check-due-reminders 只要有公開 anon key 即可呼叫，且收件人與內容由呼叫端決定；DriveBridge.gs 的 BRIDGE_TOKEN 為選填且預覽不檢查檔案位置；聊天訊息經公開 broadcast 頻道傳送、預設金鑰寫在公開程式碼中，全體聊天室與在線狀態只要求登入、未檢查白名單。 | supabase/functions/_shared/callerAuth.ts、supabase/functions/*/index.ts、gas/DriveBridge.gs、web/src/adapters/chatAdapter.ts、web/src/adapters/presenceAdapter.ts、supabase/migrations/013_chat_presence_privacy.sql |
| [ISSUE-009](009-service-role-key-mismatch.md) | 🟢 已根治 (Resolved) | 排程呼叫 Edge Function 被拒（401）：執行環境的 SUPABASE_SERVICE_ROLE_KEY 與舊版 service_role JWT 字串不同 | 設定 GitHub secret SUPABASE_SERVICE_ROLE_KEY 後手動觸發 daily-reminders，curl 收到 401；Supabase 日誌顯示請求已通過 gateway、函式有啟動，是 callerAuth 拒絕。 | supabase/functions/_shared/callerAuth.ts、supabase/functions/*/index.ts、test/edgeFunctionAuth.test.mjs |
| [ISSUE-010](010-pii-scan-missed-ids.md) | 🟢 已根治 (Resolved) | 第一次匿名化漏掉 4 個學生 email：只搜尋已知名單，沒有用學號格式比對 | 改寫歷史前的廣義掃描發現 4 個學號格式的 @gms.ndhu.edu.tw 學生 email 仍在 web/src/domain/avatars.ts 與 test/chatAndAvatars.test.mjs（也在當時上線的網頁中）。 | web/src/domain/avatars.ts、test/chatAndAvatars.test.mjs、test/noPersonalData.test.mjs |
| [ISSUE-011](011-magic-link-signup-disabled.md) | 🟢 已根治 (Resolved) | Supabase Auth 關閉註冊導致尚未建立 auth.users 的白名單成員無法寄送 Magic Link | 白名單成員（allowed_emails 啟用中）首次以 Magic Link 登入時失敗（`Signups not allowed for otp`），且缺少註冊與重設密碼介面 | `supabaseRepositoryCore.ts`、`LoginGate.tsx`、`PasswordUpdateModal.tsx`、`test/supabaseRepository.test.js` |
