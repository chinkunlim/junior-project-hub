# SPEC-004：Google Drive 資源自動對帳與自動更新

- **狀態**：Approved
- **建立日期**：2026-12-03
- **相關模組**：`web/src/domain/driveSync.ts`、`web/src/adapters/repository.ts`、`web/src/adapters/demoCollabActions.ts`、`web/src/adapters/supabaseRepository.ts`、`web/src/ui/views/resources/ResourcesView.tsx`、`web/src/App.tsx`

## 1. 問題背景

團隊在 Google Drive 共用資料夾新增、改名或刪除檔案後，網頁「Drive 資源庫」無法即時反映：
1. 網頁顯示的是 Supabase `resources` 資料表快取，必須手動點擊「同步 Drive 清單」才會向 GAS Bridge 抓取。
2. 舊版 `syncGasFolder` 僅執行 `onCreateResource`，不會清理 Drive 上已刪除/改名的舊紀錄，也不會更新標題與時間。
3. 資料庫沒有依 Google Drive File ID 去重，導致同一檔案可能重複寫入多筆紀錄。

## 2. 需求與驗收場景 (BDD: Given / When / Then)

### 場景 1：依 Google Drive File ID 自動去重並清理重複紀錄
- **Given** `resources` 中存在多筆指向同一個 Google Drive File ID（例如僅 URL 參數不同或重複匯入）的 `source = "gas_drive"` 紀錄
- **When** 執行 `computeDriveSyncPlan(existingResources, driveFiles)`
- **Then** 僅保留最新一筆作為主紀錄，其餘重複紀錄的 `id` 列入 `toArchive`，且不重複產生 `toCreate`

### 場景 2：Drive 檔案改名或更新時間時自動更新
- **Given** Drive 中的某個檔案（同一個 File ID）被改名（如 `v1.0.docx`）或修改時間更新
- **When** 執行 `computeDriveSyncPlan(existingResources, driveFiles)`
- **Then** 該筆 `gas_drive` 紀錄列入 `toUpdate`，更新 `title`、`category`、`url`；若原 `description` 為系統同步預設格式（`同步自 Google Drive (` 開頭）或空白則一併更新，若為成員手寫備註則保留原備註

### 場景 3：Drive 檔案已刪除時自動封存，但不影響手動連結
- **Given** `resources` 中有一筆 `source = "gas_drive"` 紀錄已不在 `driveFiles` 內，另有一筆 `source = "manual"` 或 `"github"` 的紀錄
- **When** 執行 `computeDriveSyncPlan(existingResources, driveFiles)`
- **Then** 已不存在於 Drive 的 `gas_drive` 紀錄列入 `toArchive`；手動或 GitHub 資源完全不受影響

### 場景 4：開啟資源頁與切回分頁時自動同步
- **Given** 使用者具備 `resources.manage` 權限且已設定 `gas_bridge_url`
- **When** 進入 `ResourcesView`、切回瀏覽器分頁（`visibilitychange` / `focus`）或定期輪詢（60 秒）時
- **Then** 自動於背景執行靜默對帳同步（含冷卻節流與防重入鎖），僅在實際有新增／更新／清理時顯示單一彙整提示，無變動時不打擾使用者
