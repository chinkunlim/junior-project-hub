# Web 前端（Vite + React + TypeScript）

採用 NotebookLM Studio 視覺系統與雙模式 Repository 架構（Demo Mode ↔ Supabase Live Mode），透過 Vite 建置並可部署至 GitHub Pages。

## 本機開發與預覽（一律綁定 `127.0.0.1`）

```bash
pnpm install
pnpm run dev        # 啟動本機開發伺服器 http://127.0.0.1:5173
pnpm run typecheck  # TypeScript 型別檢查
pnpm run build      # 建置靜態產物至 dist/
pnpm run preview    # 預覽建置成果 http://127.0.0.1:4173
```

## 架構分層

- `web/src/config/`：僅此層讀取 `import.meta.env`（`env.ts`）與建立 browser logger（`logger.ts`）。
- `web/src/domain/`：純 TypeScript 業務規則（14 項動態權限、問候語與每日語錄、行事曆與甘特計算、日/週報組裝、Audit Diff 与匯出、非破壞性 Schema 遷移、Drive URL 轉換）。
- `web/src/adapters/`：`HubRepository`、`DemoRepository`（由 `seed/project-seed.json` 初始化 + `localStorage` 版本化隔離）、`SupabaseRepository` 與 `driveBridge.ts`。
- `web/src/ui/`：NotebookLM Studio 側邊 Dock、滑動膠囊、可拖曳雙欄與 8 大功能頁面。
