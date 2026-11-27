# ISSUE-001：Live Mode 樂觀鎖未接上、RLS 寫入權限風險與重複 Supabase Client

- **狀態**：🟢 已根治 (Resolved)
- **發現日期**：2026-11-27
- **Agent**：`antigravity`
- **任務**：`TASK-004`

## 1. 現象

`web/src/data/supabaseRepository.ts` 的 `updateTask` 忽略 `expected_updated_at`；`advisor` 審查回饋與 `member` 已讀確認更新在既有 RLS 規則下恐遭阻擋；`web/src/data/presenceAdapter.ts` 另建獨立 Supabase client 而未共用登入 Session。

- **錯誤訊息**：在 Live Mode 平行編修同一任務不會觸發 `OPTIMISTIC_LOCK_CONFLICT`；已啟用 RLS 的遠端資料庫執行 `submitAdvisorReview` 或 `acknowledgeItem` 可能出現 `42501 new row violates row-level security policy` 或 0-row 靜默失敗；若 Realtime channel 要求驗證 JWT，獨立 anon client 會無法通過訂閱驗證。
- **重現步驟**：
  1. 開啟 Live Mode 並從兩個分頁同時修改同一張任務的狀態與優先級，後存檔者會直接覆蓋前者而無衝突提示。
  2. 以 `advisor` 身分送出審查回饋，或以 `member` 身分按下公告／會議已讀確認，在啟用嚴格 RLS 後檢查資料表是否成功寫入。
  3. 檢查 `web/src/data/presenceAdapter.ts` 與 `web/src/data/supabaseRepository.ts` 建立 `createClient` 的位置。
- **影響範圍**：Live Mode（Supabase 模式）的多人並發覆蓋保護、`advisor` 與 `member` 寫入權限、Realtime Presence 頻道連線安全與 `audit_logs` 稽核完整性。

## 2. 根本原因

1. 樂觀鎖邏輯（`expected_updated_at`）率先實作於 Demo Mode（`demoRepository.ts`），而在 `supabaseRepository.ts` 只做了解構剔除（避免 PostgREST 送出無效欄位），尚未補上 `.eq("updated_at", expected_updated_at)` 條件檢查與空回傳衝突拋錯。
2. 協作強化功能（`005_collaboration_enhancements.sql`）新增了 `acknowledged_by` 與 `advisor` 審查欄位寫入需求，但尚未在 `supabase/migrations/` 與 RLS 規則中開立只允許特定角色／欄位更新的 Policy 或 `SECURITY DEFINER` RPC。
3. Presence 模組為加速掛載直接另建一支 `createClient(url, anonKey)`，未複用核心 Repository 已驗證通過的 Supabase Auth Client 實例。

## 3. 修正或規避方式

- 在 `web/src/adapters/supabaseCollabHelpers.ts` 與 `web/src/adapters/supabaseRepository.ts` 實作 `supabaseUpdateTaskWithLock`，當帶有 `expected_updated_at` 時自動附加 `.eq("updated_at", expected_updated_at)` 並在 0-row 回傳時拋出「樂觀鎖衝突」錯誤（`Refs: ISSUE-001`）。
- 新增資料庫遷移 `supabase/migrations/006_rls_rpc_and_locks.sql`，建立 `SECURITY DEFINER` RPC `acknowledge_item` 與 `submit_advisor_review` 並同步寫入 `audit_logs`；`supabaseCollabHelpers.ts` 在標準 Supabase Client 下優先透過 `.rpc()` 呼叫（`Refs: ISSUE-001`）。
- 重構 `web/src/adapters/presenceAdapter.ts`、`web/src/ui/hooks/usePresence.ts` 與 `web/src/App.tsx`，讓 Live Mode Realtime Presence 共用 `repo.getClient()` 實例（`Refs: ISSUE-001`）。

## 4. 防回歸

- 已於 `test/issueFixes.test.mjs` 新增 2 支單元測試：`ISSUE-001: SupabaseRepository.updateTask enforces expected_updated_at and throws on 0-row conflict` 與 `ISSUE-001: acknowledgeItem and submitAdvisorReview call SECURITY DEFINER RPCs and presence reuses shared client`。
