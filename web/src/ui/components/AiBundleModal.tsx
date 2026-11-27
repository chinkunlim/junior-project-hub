/**
 * @file AI Multi-Entity Publish Bundle import modal supporting live JSON validation, counts preview, and batch import.
 */
import { useState } from "react";
import { parsePublishBundle, type PublishBundlePayload } from "../../domain/publishBundle.ts";
import { ModalShell } from "./UiStates.tsx";

const SAMPLE_BUNDLE = JSON.stringify({
  bundle_title: "第 12 週會議整理與分工包",
  source: "antigravity",
  announcements: [{ title: "本週實驗記錄規範更新", body: "請於週五前補充實測截圖至 Drive。", category: "公告", is_pinned: false }],
  tasks: [{ title: "補齊模型推論延遲測試", priority: "high", due_date: "2026-12-03" }],
  discussions: [{ title: "Prompt 版本控制標準", items: ["是否以 JSON schema 固定輸出？"] }],
}, null, 2);

/**
 * Render entity count summary pills for a validated PublishBundlePayload.
 * @param props Parsed bundle payload.
 * @returns Preview summary subcard JSX.
 */
function BundlePreviewSummary(props: { readonly bundle: PublishBundlePayload }) {
  const b = props.bundle;
  const rows = [
    ["公告", b.announcements.length],
    ["會議紀錄", b.meeting_notes.length],
    ["任務", b.tasks.length],
    ["階段更新", b.phase_updates.length],
    ["討論議題", b.discussions.length],
    ["Drive 資源", b.resources.length],
    ["行程", b.schedule_events.length],
  ].filter(([, count]) => Number(count) > 0);
  return (
    <div className="subcard stack" style={{ gap: 6 }}>
      <div className="small" style={{ fontWeight: 700 }}>預覽組合包：{b.bundle_title}（來源：{b.source}）</div>
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        {rows.map(([label, count]) => (
          <span key={String(label)} className="pill-tag good mono">{label} × {count}</span>
        ))}
      </div>
    </div>
  );
}

/**
 * Render AI multi-entity batch publishing import modal.
 * @param props Open flag, close callback, and bundle submit handler.
 * @returns Modal dialog JSX.
 */
export function AiBundleModal(props: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onImportBundle: (payload: PublishBundlePayload) => Promise<void>;
}) {
  const [rawJson, setRawJson] = useState(SAMPLE_BUNDLE);
  const [busy, setBusy] = useState(false);
  let parsed: PublishBundlePayload | null = null;
  let parseErr = "";
  try {
    parsed = rawJson.trim() ? parsePublishBundle(rawJson) : null;
  } catch (err) {
    parseErr = err instanceof Error ? err.message : "格式錯誤";
  }

  /**
   * Submit validated AI bundle payload and close dialog on success.
   */
  const handleConfirm = async () => {
    if (!parsed) return;
    setBusy(true);
    try {
      await props.onImportBundle(parsed);
      props.onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell open={props.open} title="AI 全類型批次發佈匯入台" disableDismiss={busy} onClose={props.onClose}>
      <div className="stack" style={{ gap: 10 }}>
        <p className="small muted" style={{ margin: 0 }}>
          貼上 AI 整理完成的 JSON 組合包，可一次匯入公告、會議紀錄、任務、階段更新、討論與資源連結。
        </p>
        <textarea
          className="textarea mono"
          style={{ minHeight: 200, fontSize: 12 }}
          aria-label="AI 批次發佈 JSON 內容"
          value={rawJson}
          onChange={(e) => setRawJson(e.target.value)}
        />
        {parseErr ? <div className="small" style={{ color: "var(--danger)" }}>{parseErr}</div> : null}
        {parsed ? <BundlePreviewSummary bundle={parsed} /> : null}
        <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRawJson(SAMPLE_BUNDLE)}>載入範例</button>
          <button type="button" className="btn btn-primary" disabled={!parsed || busy} onClick={() => void handleConfirm()}>
            {busy ? "發佈中..." : "確認批次發佈"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
