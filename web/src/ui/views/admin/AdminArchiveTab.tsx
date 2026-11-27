/**
 * @file Admin Tab 6: Archived (soft-deleted) Vault enabling safe inspection and one-click restoration.
 */
import { useState } from "react";
import type { ArchivedItemSummary } from "../../../domain/archive.ts";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { EmptyState } from "../../components/UiStates.tsx";

/**
 * Render Archived Items Vault listing all soft-deleted tasks, announcements, and resources with restore actions.
 * @param props Archived item summaries and restore callback.
 * @returns Admin Archive Vault tab JSX.
 */
export function AdminArchiveTab(props: {
  readonly items: readonly ArchivedItemSummary[];
  readonly onRestore: (entity: ArchivedItemSummary["entity"], id: string) => Promise<void>;
}) {
  const [target, setTarget] = useState<ArchivedItemSummary | null>(null);

  return (
    <div className="card stack">
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="eyebrow">軟刪除封存區（資料庫保留、介面隱藏）</div>
          <div className="h2">已歸檔封存項目與一鍵還原</div>
        </div>
        <span className="pill-tag mono">{props.items.length} 筆封存</span>
      </div>

      {!props.items.length ? (
        <EmptyState title="目前沒有已歸檔封存項目" description="任何任務、公告或資源移除後都會安全保存於此，可隨時還原。" />
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {props.items.map((item) => (
            <div key={`${item.entity}-${item.id}`} className="subcard row" style={{ justifyContent: "space-between", fontSize: 13 }}>
              <div className="stack" style={{ gap: 4 }}>
                <div className="row" style={{ gap: 6 }}>
                  <span className="pill-tag warn">{item.entityLabel}</span>
                  <strong>{item.title}</strong>
                </div>
                <span className="mono small muted">
                  封存時間：{item.archived_at.slice(0, 16).replace("T", " ")} · 操作者：{item.archived_by || "未知"}
                </span>
              </div>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setTarget(item)}>
                還原至工作區
              </button>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(target)}
        title="確認還原已歸檔項目"
        message={`確定要將「${target?.title ?? ""}」還原回正式工作區嗎？`}
        detailNote="還原後該項目會重新顯示於對應模組，並記錄至不可竄改稽核日誌。"
        confirmLabel="確認還原"
        danger={false}
        onCancel={() => setTarget(null)}
        onConfirm={() => {
          if (target) void props.onRestore(target.entity, target.id);
          setTarget(null);
        }}
      />
    </div>
  );
}
