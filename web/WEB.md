# Web 前端

純 HTML + CSS + JavaScript，不需要建置工具。檔案開頭都要有用途說明註解（`agentctl check` 會檢查）。

- `api_client.js`：提供 `apiFetch`（GET 斷線重試 1 次、寫入絕不重試、離線橫幅）、`createEventBus` 與 `createStateStore`。
- `styles.css`：內建 `--dur-hover` / `--dur-slide` / `--ease` Motion Tokens 與 `@media (pointer: coarse)` 觸控熱區。
- 離線第三方資源：用 `pnpm` 鎖版安裝後透過腳本複製到 `web/vendor/`（預設已由 `code-review-guard` 與 `.graphifyignore` 排除）。

本機預覽（只綁 `127.0.0.1`，區網看不到；不需要安裝任何東西）：

```bash
uv run python -m http.server 8000 --bind 127.0.0.1 -d web
```

然後打開 http://127.0.0.1:8000 （不要用 localhost）。
