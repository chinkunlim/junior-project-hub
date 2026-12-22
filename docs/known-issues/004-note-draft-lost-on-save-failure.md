# ISSUE-004：筆記寫入 Supabase 失敗時草稿被清空

- **狀態**：🟢 已根治 (Resolved)
- **發現日期**：2026-11-28
- **Agent**：`Claude Code`
- **任務**：`-`

## 1. 現象

在資源預覽的「引用與筆記」欄按「新增筆記」時，若 Supabase 寫入失敗（例如斷網、登入過期、RLS 拒絕），畫面頂端會出現錯誤，但引用與筆記欄位仍被清空，使用者以為已存檔，內容就此遺失；編輯筆記失敗時也會直接關閉編輯模式。

- **錯誤訊息**：依失敗原因而定（例如 `resource_annotations.insert` 的 RLS / 網路錯誤），顯示於 App 錯誤橫幅。
- **重現步驟**：Live 模式下斷網或讓 session 過期 → 在筆記欄輸入內容 → 按「新增筆記」。
- **影響範圍**：`web/src/ui/hooks/useHubApp.ts`、`web/src/App.tsx`、`web/src/ui/views/resources/ResourceNotesPanel.tsx`。

## 2. 根本原因

`useHubApp().runAction` 會 catch 所有例外並只設定錯誤橫幅，回傳 `Promise<void>`；呼叫端無從得知寫入失敗，`NoteComposer` 在 `await onSave()` 之後無條件清空草稿。

## 3. 修正或規避方式

- `useHubApp` 新增 `tryAction`（成功回傳 `true`、失敗顯示橫幅並回傳 `false`），`runAction` 改為包裝它，其他呼叫端不受影響。
- `App.tsx` 的筆記新增／更新／刪除改用 `tryAction`，再以 `domain/actionResult.ts` 的 `ensureActionSucceeded` 將 `false` 轉回例外。
- `ResourceNotesPanel` 捕捉例外：新增失敗保留草稿並 toast 提示，編輯失敗維持編輯模式。

## 4. 防回歸

- `test/actionResult.test.mjs`：`ensureActionSucceeded passes on success and throws with the given message on failure`。

## 相關文件

- [SPEC-001](../specs/001-junior-project-hub-design.md)
