/**
 * @file Command Palette global search modal (Cmd/Ctrl+K) jumping directly to any module item.
 */
import { useState } from "react";
import { searchHubDataset, type GlobalSearchResult } from "../../domain/globalSearch.ts";
import type { HubDataset } from "../../domain/types.ts";
import { Icon } from "./Icons.tsx";
import { EmptyState, ModalShell } from "./UiStates.tsx";

/**
 * Render global workspace search modal with live multi-module filtering.
 * @param props Open state, dataset snapshot, close handler, and deep-link navigation callback.
 * @returns CommandPalette modal JSX.
 */
export function CommandPalette(props: {
  readonly open: boolean;
  readonly dataset: HubDataset;
  readonly onClose: () => void;
  readonly onSelectResult: (result: GlobalSearchResult) => void;
}) {
  const [query, setQuery] = useState("");
  const results = searchHubDataset(props.dataset, query);

  return (
    <ModalShell open={props.open} title="全域快速搜尋（⌘K / Ctrl+K）" onClose={props.onClose}>
      <div className="stack" style={{ gap: 10 }}>
        <div className="row" style={{ gap: 8 }}>
          <Icon name="search" />
          <input
            className="input"
            autoFocus
            placeholder="搜尋任務、甘特階段、階段討論、會議決議、公告或 Drive 連結..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="stack" style={{ gap: 6, maxHeight: "54vh", overflowY: "auto" }}>
          {!query.trim() ? (
            <EmptyState title="輸入關鍵字跨頁搜尋" description="可搜尋 @量表、IRB、王老師、各階段名稱、公告或資源 URL。" />
          ) : results.length ? (
            results.map((r) => (
              <button
                key={r.id}
                type="button"
                className="subcard row"
                style={{ justifyContent: "space-between", textAlign: "left" }}
                onClick={() => {
                  props.onSelectResult(r);
                  setQuery("");
                  props.onClose();
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{r.title}</div>
                  <div className="small muted">{r.subtitle}</div>
                </div>
                <span className="pill-tag good">{r.badge}</span>
              </button>
            ))
          ) : (
            <EmptyState title="找不到相符項目" description="請嘗試其他關鍵字（已歸檔項目不會列入一般搜尋）。" />
          )}
        </div>
      </div>
    </ModalShell>
  );
}
