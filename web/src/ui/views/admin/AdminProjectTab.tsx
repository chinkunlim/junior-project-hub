/**
 * @file Admin Tab 5: Project metadata, dates, Drive/GAS/Calendar links, and JSON backup/restore.
 */
import { useState } from "react";
import type { ProjectSettings } from "../../../domain/types.ts";

/**
 * Trigger JSON backup file download in browser.
 * @param jsonText Serialized dataset string.
 */
function downloadBackup(jsonText: string): void {
  const blob = new Blob([jsonText], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `junior-project-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Render Project Settings and JSON backup/restore panel.
 * @param props Project settings, mode, and save/export/import/reset callbacks.
 * @returns Project Admin tab JSX.
 */
export function AdminProjectTab(props: {
  readonly settings: ProjectSettings;
  readonly mode: "demo" | "live";
  readonly onSave: (patch: Partial<ProjectSettings>) => Promise<void>;
  readonly onExportJson: () => Promise<string>;
  readonly onImportJson: (jsonText: string) => Promise<void>;
  readonly onResetDemo: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(props.settings);

  /**
   * Read uploaded JSON backup file and invoke repository import.
   * @param e File change event.
   */
  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => void props.onImportJson(String(reader.result || ""));
    reader.readAsText(file);
  };

  return (
    <div className="card stack" style={{ maxWidth: 820 }}>
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="eyebrow">資料表：project_settings（程式碼與數據完全分離）</div>
          <div className="h2">專案基本資訊、時程起訖與 Google 整合連結</div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => props.onSave(draft)}>儲存至資料庫</button>
      </div>

      <label className="small">專案名稱<input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
      <label className="small">副標題 / 研究主題<input className="input" value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} /></label>

      <div className="grid-2" style={{ gap: 10 }}>
        <label className="small">專案開始日期（project_start_date）<input className="input mono" type="date" value={draft.project_start_date} onChange={(e) => setDraft({ ...draft, project_start_date: e.target.value })} /></label>
        <label className="small">專案結束日期（project_end_date）<input className="input mono" type="date" value={draft.project_end_date} onChange={(e) => setDraft({ ...draft, project_end_date: e.target.value })} /></label>
      </div>

      <div className="grid-2" style={{ gap: 10 }}>
        <label className="small">指導老師姓名<input className="input" value={draft.advisor_name} onChange={(e) => setDraft({ ...draft, advisor_name: e.target.value })} /></label>
        <label className="small">指導老師 Email<input className="input mono" value={draft.advisor_email} onChange={(e) => setDraft({ ...draft, advisor_email: e.target.value })} /></label>
      </div>

      <label className="small">Google Drive 共用根資料夾 URL<input className="input mono" value={draft.drive_root_url} onChange={(e) => setDraft({ ...draft, drive_root_url: e.target.value })} /></label>
      <div className="grid-2" style={{ gap: 10 }}>
        <label className="small">GAS Drive Bridge URL<input className="input mono" value={draft.gas_bridge_url} onChange={(e) => setDraft({ ...draft, gas_bridge_url: e.target.value })} /></label>
        <label className="small">GAS Bridge Token（選填）<input className="input mono" type="password" value={draft.gas_bridge_token} onChange={(e) => setDraft({ ...draft, gas_bridge_token: e.target.value })} /></label>
      </div>
      <label className="small">Google Calendar Embed URL<input className="input mono" value={draft.google_calendar_embed_url} onChange={(e) => setDraft({ ...draft, google_calendar_embed_url: e.target.value })} /></label>

      <div className="subcard row" style={{ justifyContent: "space-between", fontSize: 13 }}>
        <span>數據備份與安全更新（更新程式不覆蓋既有數據）</span>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={async () => downloadBackup(await props.onExportJson())}>
            匯出全部 JSON
          </button>
          <label className="btn btn-soft btn-sm" style={{ cursor: "pointer" }}>
            匯入還原 JSON
            <input type="file" accept="application/json" hidden onChange={handleImportFile} />
          </label>
          {props.mode === "demo" ? (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => props.onResetDemo()}>
              重置 Demo 初始資料
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
