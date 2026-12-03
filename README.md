# junior-project-hub

《腦中的小怪獸製造所》大三團隊專題協作中心：結合 NotebookLM Studio 視覺語言、雙模式架構（開箱即用 Demo Mode ↔ Supabase Live Mode）、多階段甘特圖、動態 14 項權限矩陣、防竄改 Audit Log 與自動日報/週報引擎，可一鍵部署至 GitHub Pages。

## 第一次在這台電腦使用

1. 取得程式（已經在本機就略過）

```bash
git clone <repo-url> && cd junior-project-hub
```

2. 檢查並修復環境：啟用 git hook、建立 `.env`、建立 `DATA_DIR`、檢查 Node / pnpm（只修這個專案，不安裝全域工具）

```bash
python3 scripts/agentctl.py doctor --fix
```

3. 安裝依賴（pnpm 隔離安裝至 `node_modules/`）：

```bash
python3 scripts/agentctl.py setup --install
```

4. 啟動本機網頁或建置（只綁 `127.0.0.1`；不填 Supabase 金鑰即自動以完整 Demo Mode 運行）：

```bash
pnpm run dev      # http://127.0.0.1:5173
pnpm run build    # 輸出靜態網站至 dist/
```

5. 若要切換為線上 Supabase + Resend + Google Drive Bridge，請參閱 [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md)。

> 換電腦時：資料不在 git 裡，另外複製整個 `DATA_DIR`（路徑寫在 `.env`）。
> 搬移或改名專案資料夾後：執行一次 `python3 scripts/agentctl.py doctor --fix`（重建記住舊位置的 `.venv`）。

## 確認一切正常

註解、分層、秘密、lint、型別、目錄樹

```bash
python3 scripts/agentctl.py check
```

專案測試

```bash
node --test
```

瀏覽器 smoke 測試（第一次要先裝一次 Chromium，約 250 MB，放在 `node_modules` 內）

```bash
PLAYWRIGHT_BROWSERS_PATH=0 pnpm exec playwright install chromium
```

```bash
pnpm run test:e2e
```

## 部署到線上（Supabase / Google Apps Script）

CLI 都裝在專案內，第一次要各登入一次（`pnpm exec supabase login`、`pnpm exec clasp login --user bridge`），細節見 [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md)。

```bash
pnpm exec supabase db push --remote
```

```bash
pnpm exec supabase functions deploy send-notification --use-api --remote
```

```bash
pnpm exec supabase functions deploy check-due-reminders --use-api --remote
```

```bash
pnpm run gas:deploy
```

網頁本身在推送到 GitHub `main` 後由 GitHub Actions 自動部署到 GitHub Pages。

## 和 AI Agent 一起開發

用 Claude Code、Antigravity、Cursor 等工具打開這個資料夾，Agent 會自動讀 `AGENTS.md`。直接用口語下指令：

| 你說 | Agent 會做 |
|---|---|
| 「開工」「繼續上次的」 | 看交接看板、上次的下一步、未完成的任務 |
| 「新功能：…」 | 建任務卡，寫測試與程式 |
| 「commit」 | 檢查後本機 commit（英文訊息，不會推送） |
| 「去上課」「先暫停」 | 記下進度，下次接著做 |
| 「收工」 | 更新所有文件、測試、寫對話紀錄與摘要、更新交接看板、commit 並推送到 GitHub |
| 「推上去」 | 列出要推送的 commit，等你同意 |
| 「出版本」「專案完成了」 | 完成驗收；`--tag` 時升版並打 tag |

完整對照表見 [`AGENTS.md`](AGENTS.md) §1。

## 常用指令

```bash
python3 scripts/agentctl.py status
```

```bash
python3 scripts/agentctl.py task create "標題" --agent <名字>
```

```bash
python3 scripts/agentctl.py commit --agent <名字>
```

```bash
python3 scripts/agentctl.py closeout --agent <名字>
```

全部子指令

```bash
python3 scripts/agentctl.py --help
```

## 各部分說明

- [`web/WEB.md`](web/WEB.md) — 網頁前端（本機預覽）

## 文件索引

- [`AGENTS.md`](AGENTS.md) — Agent 規則與「文件放哪裡」對照表
- [`.agents/handoff/LATEST.md`](.agents/handoff/LATEST.md) — 交接看板
- `.agents/conversations/` — 每次對話的逐字稿與摘要（本機，不進 git）
- [`docs/adr/DECISIONS.md`](docs/adr/DECISIONS.md) — 架構決策
- [`docs/known-issues/KNOWN_ISSUES.md`](docs/known-issues/KNOWN_ISSUES.md) — 已知問題
- [`docs/specs/SPECS.md`](docs/specs/SPECS.md) — 需求規格
- [`docs/design/MULTI_ROLE_AUDIT_REPORT.md`](docs/design/MULTI_ROLE_AUDIT_REPORT.md) — 多角色專業審計報告與待重驗清單
- [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md) — 系統架構與目錄樹（依賴圖、審計報告需要時用 `agentctl graph` / `agentctl audit` 產生）
- [`docs/standards/PROJECT_RULES.md`](docs/standards/PROJECT_RULES.md) — 本專案特有的規則
- [`CHANGELOG.md`](CHANGELOG.md) — 版本變更
