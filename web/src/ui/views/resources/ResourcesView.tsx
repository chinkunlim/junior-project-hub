/**
 * @file Google Drive & GitHub Resources view with GAS Bridge sync/upload and live /preview iframe.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { listDriveFolderFiles, uploadDriveFile } from "../../../adapters/driveBridge.ts";
import type {
  CreateResourceAnnotationInput,
  CreateResourceInput,
  UpdateResourceAnnotationInput,
} from "../../../adapters/repository.ts";
import { createLogger } from "../../../config/logger.ts";
import {
  computeDriveSyncPlan,
  formatDriveSyncToast,
  hasDriveSyncChanges,
  type DriveSyncPlan,
} from "../../../domain/driveSync.ts";
import { detectResourceCategory, toDriveEmbedUrl } from "../../../domain/driveUrl.ts";
import { hasPermission } from "../../../domain/permissions.ts";
import type {
  HubDataset,
  MemberProfile,
  ProjectSettings,
  ResourceAnnotation,
  ResourceCategory,
} from "../../../domain/types.ts";
import { Icon } from "../../components/Icons.tsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { CustomSelect } from "../../components/CustomSelect.tsx";
import { SegmentedControl } from "../../components/SegmentedControl.tsx";
import { EmptyState, ModalShell } from "../../components/UiStates.tsx";
import { PdfQuoteViewer } from "./PdfQuoteViewer.tsx";
import { ResourceNotesPanel, type QuoteRequest } from "./ResourceNotesPanel.tsx";

type CatFilter = "all" | ResourceCategory;

const logger = createLogger("ui/ResourcesView");
const AUTO_SYNC_COOLDOWN_MS = 15_000;
const AUTO_SYNC_INTERVAL_MS = 60_000;

/**
 * Split a Drive resource title like `02 專題計劃書 / 檔名.docx` into folder and file name.
 * @param title Raw resource title string.
 * @returns Folder label (empty when at root) and clean file name.
 */
function splitResourceFolder(title: string): { readonly folder: string; readonly fileName: string } {
  const idx = title.lastIndexOf(" / ");
  if (idx <= 0) return { folder: "", fileName: title };
  return { folder: title.slice(0, idx).trim(), fileName: title.slice(idx + 3).trim() };
}

/**
 * Resolve display/filter category, inferring PDF/Docs/Slides/Sheets from title/description when stored as `other`.
 * @param res Resource item record.
 * @returns Effective ResourceCategory.
 */
function resolveResourceCategory(res: HubDataset["resources"][number]): ResourceCategory {
  if (res.category !== "other") return res.category;
  return detectResourceCategory(res.url, res.description, res.title);
}

/**
 * Render Drive Preview drawer: native /preview iframe (or PDF select-to-quote viewer), quote + note sidebar, and comment editor.
 * @param props Selected resource item, edit permission, and update callback.
 * @returns Preview panel JSX.
 */
function DrivePreviewPanel(props: {
  readonly resource: HubDataset["resources"][number] | null;
  readonly settings: ProjectSettings;
  readonly user: MemberProfile;
  readonly annotations: readonly ResourceAnnotation[];
  readonly canManage: boolean;
  readonly onCollapse: () => void;
  readonly onSaveComment: (id: string, description: string) => Promise<void>;
  readonly onCreateAnnotation: (input: CreateResourceAnnotationInput) => Promise<void>;
  readonly onUpdateAnnotation: (id: string, patch: UpdateResourceAnnotationInput) => Promise<void>;
  readonly onDeleteAnnotation: (id: string) => Promise<void>;
  readonly onToast: (msg: string) => void;
}) {
  const [commentDraft, setCommentDraft] = useState(props.resource?.description ?? "");
  const [saving, setSaving] = useState(false);
  const [quoteRequest, setQuoteRequest] = useState<QuoteRequest | null>(null);

  useEffect(() => {
    setCommentDraft(props.resource?.description ?? "");
  }, [props.resource?.id, props.resource?.description]);

  useEffect(() => {
    setQuoteRequest(null);
  }, [props.resource?.id]);

  if (!props.resource) return null;
  const effectiveCategory = resolveResourceCategory(props.resource);
  const embedUrl = toDriveEmbedUrl(props.resource.url);
  const isEmbeddable = embedUrl.includes("docs.google.com/") || embedUrl.includes("drive.google.com/file/");

  /**
   * Save edited resource comment/description back to repository.
   * @param e Form submit event.
   */
  const handleSaveComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!props.resource) return;
    setSaving(true);
    try {
      await props.onSaveComment(props.resource.id, commentDraft.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span className="eyebrow">Google Drive 內嵌預覽</span>
        <div className="row" style={{ gap: 6 }}>
          <a className="btn btn-ghost btn-sm" href={props.resource.url} target="_blank" rel="noreferrer">
            <Icon name="external" />
            另開編輯
          </a>
          <button type="button" className="btn btn-soft btn-sm" onClick={props.onCollapse}>
            收合預覽
          </button>
        </div>
      </div>
      <div className="pdf-split-layout">
        {effectiveCategory === "pdf" ? (
          <PdfQuoteViewer
            key={props.resource.id}
            resource={props.resource}
            settings={props.settings}
            onQuote={(sel) => setQuoteRequest({ quote: sel.quote, pageNumber: sel.pageNumber, nonce: Date.now() })}
          />
        ) : isEmbeddable ? (
          <div className="stack" style={{ gap: 6 }}>
            <iframe title={props.resource.title} src={embedUrl} className="resource-preview-frame" />
            <div className="small muted">
              想引用文字：從預覽中複製後，貼到右側「引用原文」欄位。若顯示無法存取，請確認檔案已設為「知道連結的任何人可檢視」。
            </div>
          </div>
        ) : (
          <div className="subcard stack" style={{ minHeight: 160, justifyContent: "center", textAlign: "center" }}>
            <div style={{ fontWeight: 600 }}>{props.resource.title}</div>
            <div className="small muted">此類型連結（例如 GitHub Repo）請點擊右上角「另開編輯」檢視完整內容。</div>
          </div>
        )}
        <ResourceNotesPanel
          resource={props.resource}
          user={props.user}
          annotations={props.annotations}
          quoteRequest={quoteRequest}
          onCreateAnnotation={props.onCreateAnnotation}
          onUpdateAnnotation={props.onUpdateAnnotation}
          onDeleteAnnotation={props.onDeleteAnnotation}
          onToast={props.onToast}
        />
      </div>
      {props.canManage ? (
        <form className="subcard stack" style={{ gap: 8 }} onSubmit={handleSaveComment}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>資源備註 / Comment</div>
          <textarea
            className="textarea"
            rows={2}
            value={commentDraft}
            placeholder="為這份文件加上組員備註、版本說明或閱讀重點..."
            onChange={(e) => setCommentDraft(e.target.value)}
          />
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={props.onCollapse}>
              收合此預覽
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? "儲存中..." : "儲存備註"}
            </button>
          </div>
        </form>
      ) : (
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={props.onCollapse}>
            收合此預覽
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Render the Google Drive & GitHub Resources Hub with GAS Bridge integration.
 * @param props Dataset, active user, resource CRUD callbacks, and toast notifier.
 * @returns Resources section JSX.
 */
export function ResourcesView(props: {
  readonly dataset: HubDataset;
  readonly user: MemberProfile;
  readonly onCreateResource: (input: CreateResourceInput) => Promise<void>;
  readonly onUpdateResource: (id: string, patch: { readonly title?: string; readonly url?: string; readonly description?: string; readonly category?: ResourceCategory }) => Promise<void>;
  readonly onDeleteResource: (id: string) => Promise<void>;
  readonly onApplyDriveSync: (plan: DriveSyncPlan, toast?: string) => Promise<void>;
  readonly onCreateAnnotation: (input: CreateResourceAnnotationInput) => Promise<void>;
  readonly onUpdateAnnotation: (id: string, patch: UpdateResourceAnnotationInput) => Promise<void>;
  readonly onDeleteAnnotation: (id: string) => Promise<void>;
  readonly onToast: (msg: string) => void;
}) {
  const [cat, setCat] = useState<CatFilter>("all");
  const [folderFilter, setFolderFilter] = useState<string>("all");
  const [expandedId, setExpandedId] = useState<string>("");
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [desc, setDesc] = useState("");
  const [archiveTargetId, setArchiveTargetId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const canManage = hasPermission(props.user, "resources.manage");
  const hasGasBridge = Boolean(props.dataset.project_settings.gas_bridge_url.trim());
  const syncInFlightRef = useRef(false);
  const lastAutoSyncRef = useRef(0);
  const resourcesRef = useRef(props.dataset.resources);
  const settingsRef = useRef(props.dataset.project_settings);
  const onApplyDriveSyncRef = useRef(props.onApplyDriveSync);
  const onToastRef = useRef(props.onToast);
  resourcesRef.current = props.dataset.resources;
  settingsRef.current = props.dataset.project_settings;
  onApplyDriveSyncRef.current = props.onApplyDriveSync;
  onToastRef.current = props.onToast;

  useEffect(() => {
    if (!expandedId) return undefined;
    /**
     * Collapse inline resource preview when Escape is pressed.
     * @param e Keyboard event.
     */
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setExpandedId(""); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expandedId]);

  const folderNames = Array.from(
    new Set(props.dataset.resources.map((r) => splitResourceFolder(r.title).folder).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b, "zh-Hant"));
  const filtered = props.dataset.resources.filter((r) => {
    if (cat !== "all" && resolveResourceCategory(r) !== cat) return false;
    if (folderFilter !== "all" && splitResourceFolder(r.title).folder !== folderFilter) return false;
    return true;
  });

  /**
   * Reconcile Google Drive files via GAS Bridge (deduplicate, update renamed/modified, archive deleted).
   * @param silent True for automatic background sync (throttled and quiet when unchanged).
   */
  const runDriveSync = useCallback(async (silent: boolean) => {
    if (syncInFlightRef.current) return;
    if (silent) {
      if (!settingsRef.current.gas_bridge_url.trim()) return;
      if (Date.now() - lastAutoSyncRef.current < AUTO_SYNC_COOLDOWN_MS) return;
    }
    syncInFlightRef.current = true;
    setSyncing(true);
    try {
      const files = await listDriveFolderFiles(settingsRef.current);
      lastAutoSyncRef.current = Date.now();
      const plan = computeDriveSyncPlan(resourcesRef.current, files);
      const toast = formatDriveSyncToast(plan, silent);
      if (hasDriveSyncChanges(plan)) {
        await onApplyDriveSyncRef.current(plan, toast);
      } else if (toast) {
        onToastRef.current(toast);
      }
    } catch (err) {
      if (silent) {
        logger.warn("auto Drive sync skipped", err instanceof Error ? err.message : String(err));
      } else {
        onToastRef.current(err instanceof Error ? err.message : "GAS 同步失敗");
      }
    } finally {
      syncInFlightRef.current = false;
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (!canManage || !hasGasBridge) return undefined;
    void runDriveSync(true);
    /**
     * Trigger silent Drive sync when returning to this browser tab.
     */
    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") void runDriveSync(true);
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    const timer = window.setInterval(() => void runDriveSync(true), AUTO_SYNC_INTERVAL_MS);
    return () => {
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      window.clearInterval(timer);
    };
  }, [canManage, hasGasBridge, runDriveSync]);

  /**
   * Read browser file as base64 and upload via GAS Drive Bridge.
   * @param e File input change event.
   */
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const rawResult = String(reader.result || "");
      const base64 = rawResult.includes(",") ? rawResult.split(",")[1] : rawResult;
      try {
        const created = await uploadDriveFile(props.dataset.project_settings, {
          name: file.name,
          mimeType: file.type || "application/octet-stream",
          base64,
        });
        await props.onCreateResource(created);
        props.onToast(`已上傳 ${file.name} 至團隊 Google Drive`);
      } catch (err) {
        props.onToast(err instanceof Error ? err.message : "上傳失敗");
      }
    };
    reader.readAsDataURL(file);
  };

  /**
   * Submit manual resource URL form.
   * @param e Form event.
   */
  const submitLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !url.trim()) return;
    await props.onCreateResource({ title: title.trim(), url: url.trim(), description: desc.trim() });
    setTitle("");
    setUrl("");
    setDesc("");
    setModalOpen(false);
  };

  return (
    <section className="view-enter">
      <div className="card continue" style={{ marginBottom: "var(--gap)" }}>
        <div className="meeting-badge-disc"><Icon name="resources" large /></div>
        <div>
          <div className="eyebrow">Google Drive 共用資料夾 ＋ GAS Bridge ＋ GitHub</div>
          <div style={{ fontWeight: 700 }}>
            簡報、計畫書與研究量表維持於 Google Drive 原生共編，網頁提供分類入口與即時內嵌預覽
          </div>
        </div>
        <div className="row">
          <a className="btn btn-soft btn-sm" href={props.dataset.project_settings.drive_root_url || "#"} target="_blank" rel="noreferrer">
            <Icon name="external" />
            開啟 Drive 資料夾
          </a>
          {canManage ? (
            <>
              <button type="button" className="btn btn-ghost btn-sm" disabled={syncing} onClick={() => void runDriveSync(false)}>
                <Icon name="refresh" />
                {syncing ? "同步中…" : "同步 Drive 清單"}
              </button>
              <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                <Icon name="upload" />
                上傳至 Drive
                <input type="file" hidden onChange={handleFileUpload} />
              </label>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
                <Icon name="plus" />
                新增資源連結
              </button>
            </>
          ) : null}
        </div>
      </div>

      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: "var(--s4)" }}>
        <SegmentedControl
          value={cat}
          onChange={setCat}
          options={[
            { id: "all", label: "全部資源" },
            { id: "docs", label: "Docs" },
            { id: "slides", label: "Slides" },
            { id: "sheets", label: "Sheets" },
            { id: "pdf", label: "PDF" },
            { id: "github", label: "GitHub" },
          ]}
        />
        {folderNames.length > 0 ? (
          <CustomSelect
            ariaLabel="依資料夾篩選"
            style={{ minWidth: 160 }}
            value={folderFilter}
            options={[
              { value: "all", label: "全部資料夾" },
              ...folderNames.map((f) => ({ value: f, label: f })),
            ]}
            onChange={setFolderFilter}
          />
        ) : null}
      </div>

      <div className="card stack" style={{ gap: 0 }}>
        {filtered.length === 0 ? (
          <div className="small muted" style={{ padding: "12px 4px" }}>
            目前尚無資源連結。請於共用 Google Drive 資料夾放入檔案後點擊「同步 Drive 清單」，或直接「+ 新增資源連結」。
          </div>
        ) : null}
        {filtered.map((res, idx) => {
          const { folder, fileName } = splitResourceFolder(res.title);
          const isExpanded = expandedId === res.id;
          return (
            <div key={res.id}>
              <div
                className={`typo-index-row resource-index-row${isExpanded ? " is-selected" : ""}`}
                onClick={() => setExpandedId((cur) => (cur === res.id ? "" : res.id))}
              >
                <span className="mono small" style={{ color: "var(--primary)", fontWeight: 600 }}>
                  {String(idx + 1).padStart(2, "0")} / {resolveResourceCategory(res).toUpperCase()}
                </span>
                <div className="stack" style={{ minWidth: 0, gap: 4 }}>
                  <div className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    {folder ? <span className="pill-tag">{folder}</span> : null}
                    <span style={{ fontWeight: 700, wordBreak: "break-word" }}>{fileName}</span>
                  </div>
                  <div className="small muted">{res.description || res.source}</div>
                </div>
                <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                  <span
                    style={{
                      display: "inline-flex",
                      color: "var(--muted)",
                      transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
                      transition: "transform 220ms var(--ease)",
                    }}
                    aria-hidden="true"
                  >
                    <Icon name="chevronRight" />
                  </span>
                  {canManage ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      aria-label="封存移除資源"
                      onClick={(e) => { e.stopPropagation(); setArchiveTargetId(res.id); }}
                    >
                      <Icon name="trash" />
                    </button>
                  ) : null}
                </div>
              </div>
              <div className={`resource-accordion${isExpanded ? " is-open" : ""}`}>
                <div className="resource-accordion-inner">
                  {isExpanded ? (
                    <DrivePreviewPanel
                      resource={res}
                      settings={props.dataset.project_settings}
                      user={props.user}
                      annotations={props.dataset.resource_annotations ?? []}
                      canManage={canManage}
                      onCollapse={() => setExpandedId("")}
                      onSaveComment={(id, description) => props.onUpdateResource(id, { description })}
                      onCreateAnnotation={props.onCreateAnnotation}
                      onUpdateAnnotation={props.onUpdateAnnotation}
                      onDeleteAnnotation={props.onDeleteAnnotation}
                      onToast={props.onToast}
                    />
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(archiveTargetId)}
        title="確認封存移除資源連結"
        message="確定要將此 Google Drive / GitHub 資源移出清單嗎？"
        detailNote="資源紀錄將保留於資料庫中（標記封存時間與人員）並隱藏於介面，Google Drive 原檔不會被刪除。"
        confirmLabel="確認封存移除"
        onCancel={() => setArchiveTargetId(null)}
        onConfirm={() => {
          if (archiveTargetId) void props.onDeleteResource(archiveTargetId);
          setArchiveTargetId(null);
        }}
      />

      <ModalShell open={modalOpen} title="新增 Google Drive / GitHub 資源連結" onClose={() => setModalOpen(false)}>
        <form className="stack" onSubmit={submitLink}>
          <label className="small">資源名稱<input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="small">連結 URL<input className="input mono" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/..." /></label>
          <label className="small">說明備註<textarea className="textarea" value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
          <button type="submit" className="btn btn-primary">加入資源庫</button>
        </form>
      </ModalShell>
    </section>
  );
}
