/**
 * @file Interactive PDF.js viewer with GAS Bridge proxy loading, text-selection highlights, page notes, and Markdown study digest export.
 */
import { useEffect, useMemo, useState } from "react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import "pdfjs-dist/web/pdf_viewer.css";
import { fetchDriveFilePreview } from "../../../adapters/driveBridge.ts";
import type { CreateResourceAnnotationInput, UpdateResourceAnnotationInput } from "../../../adapters/repository.ts";
import { extractDriveFileId, toDriveEmbedUrl } from "../../../domain/driveUrl.ts";
import { buildAnnotationDigestMarkdown } from "../../../domain/pdfAnnotations.ts";
import { hasPermission } from "../../../domain/permissions.ts";
import type {
  AnnotationColor,
  MemberProfile,
  ProjectSettings,
  ResourceAnnotation,
  ResourceItem,
} from "../../../domain/types.ts";
import {
  getAnnotationColorStyle,
  HIGHLIGHT_COLORS,
  PdfPageCanvas,
  type PendingSelection,
} from "./PdfPageCanvas.tsx";

GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

/**
 * Render an interactive PDF.js viewer with GAS proxy loading, highlight/note creation, and study digest sidebar.
 * @param props Resource item, project settings, annotations list, user profile, and CRUD callbacks.
 * @returns PDF viewer and annotation workspace JSX.
 */
export function PdfAnnotationViewer(props: {
  readonly resource: ResourceItem;
  readonly settings: ProjectSettings;
  readonly user: MemberProfile;
  readonly annotations: readonly ResourceAnnotation[];
  readonly onCreateAnnotation: (input: CreateResourceAnnotationInput) => Promise<void>;
  readonly onUpdateAnnotation: (id: string, patch: UpdateResourceAnnotationInput) => Promise<void>;
  readonly onDeleteAnnotation: (id: string) => Promise<void>;
  readonly onToast: (msg: string) => void;
}) {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [useLegacyIframe, setUseLegacyIframe] = useState(true);
  const [scale, setScale] = useState(1.1);
  const [activeColor, setActiveColor] = useState<AnnotationColor>("yellow");
  const [pendingSel, setPendingSel] = useState<PendingSelection | null>(null);
  const [pendingNote, setPendingNote] = useState("");
  const [pageNoteNum, setPageNoteNum] = useState(1);
  const [pageNoteText, setPageNoteText] = useState("");
  const [showPageNoteBox, setShowPageNoteBox] = useState(false);
  const [activeAnnotationId, setActiveAnnotationId] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editDraft, setEditDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const fileId = useMemo(() => extractDriveFileId(props.resource.url), [props.resource.url]);
  const hasGasBridge = Boolean((props.settings.gas_bridge_url || "").trim());
  const canManageAll = hasPermission(props.user, "resources.manage");
  const resourceAnnotations = useMemo(
    () =>
      [...props.annotations]
        .filter((a) => a.resource_id === props.resource.id)
        .sort((a, b) => (a.page_number !== b.page_number ? a.page_number - b.page_number : a.created_at.localeCompare(b.created_at))),
    [props.annotations, props.resource.id],
  );

  useEffect(() => {
    setPendingSel(null);
    setPendingNote("");
    setShowPageNoteBox(false);
    setUseLegacyIframe(true);
    setPdfDoc(null);
    setLoadError(null);
  }, [props.resource.id]);

  useEffect(() => {
    if (useLegacyIframe || !hasGasBridge || !fileId) return undefined;
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    /**
     * Load PDF binary through GAS Drive Bridge and initialize PDF.js document.
     */
    const loadFromGas = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const payload = await fetchDriveFilePreview(props.settings, fileId);
        if (cancelled) return;
        const task = getDocument({ data: payload.bytes });
        loadedDoc = await task.promise;
        if (cancelled) {
          await (loadedDoc as unknown as { destroy?: () => Promise<void> }).destroy?.();
          return;
        }
        setPdfDoc(loadedDoc);
      } catch (err) {
        if (!cancelled) {
          setLoadError((err as Error).message || "無法透過 GAS 載入 PDF 預覽");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadFromGas();
    return () => {
      cancelled = true;
      if (loadedDoc) void (loadedDoc as unknown as { destroy?: () => Promise<void> }).destroy?.();
    };
  }, [props.settings, fileId, hasGasBridge, useLegacyIframe]);

  /**
   * Load a local PDF file chosen by the user for offline/demo annotation testing.
   * @param file Local PDF File object.
   */
  const handleLocalPdfFile = async (file: File | undefined) => {
    if (!file) return;
    setLoading(true);
    setLoadError(null);
    try {
      const buf = await file.arrayBuffer();
      const doc = await getDocument({ data: new Uint8Array(buf) }).promise;
      setPdfDoc(doc);
      setUseLegacyIframe(false);
    } catch (err) {
      setLoadError(`無法讀取本機 PDF：${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Persist the currently selected PDF text as a highlight + optional note in DB.
   */
  const handleSaveSelection = async () => {
    if (!pendingSel) return;
    setSaving(true);
    try {
      await props.onCreateAnnotation({
        resource_id: props.resource.id,
        page_number: pendingSel.pageNumber,
        kind: "highlight",
        color: activeColor,
        quote: pendingSel.quote,
        note: pendingNote.trim(),
        rects: pendingSel.rects,
      });
      window.getSelection()?.removeAllRanges();
      setPendingSel(null);
      setPendingNote("");
    } finally {
      setSaving(false);
    }
  };

  /**
   * Persist a standalone page note without text selection in DB.
   * @param e Form submit event.
   */
  const handleSavePageNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageNoteText.trim()) return;
    setSaving(true);
    try {
      await props.onCreateAnnotation({
        resource_id: props.resource.id,
        page_number: pageNoteNum,
        kind: "note",
        color: activeColor,
        quote: "",
        note: pageNoteText.trim(),
        rects: [],
      });
      setPageNoteText("");
      setShowPageNoteBox(false);
    } finally {
      setSaving(false);
    }
  };

  /**
   * Copy all highlights & notes for this PDF as formatted Markdown for study notes.
   */
  const handleCopyDigest = async () => {
    const md = buildAnnotationDigestMarkdown(props.resource.title, resourceAnnotations);
    try {
      await navigator.clipboard.writeText(md);
      props.onToast("已複製 Markdown 劃記筆記整理，可直接貼到講義或討論區");
    } catch {
      props.onToast("無法自動寫入剪貼簿，請手動複製筆記內容");
    }
  };

  const embedUrl = toDriveEmbedUrl(props.resource.url);
  const pageCount = pdfDoc?.numPages ?? 0;

  return (
    <div className="pdf-workspace">
      <div className="pdf-toolbar">
        <div className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span className="eyebrow">PDF.js 講義劃記工作區</span>
          {pageCount > 0 ? <span className="pill-tag">共 {pageCount} 頁</span> : null}
          <div className="row" style={{ gap: 4 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}>
              −
            </button>
            <span className="mono small">{Math.round(scale * 100)}%</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setScale((s) => Math.min(2.2, +(s + 0.15).toFixed(2)))}>
              +
            </button>
          </div>
        </div>
        <div className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`pdf-color-chip${activeColor === c.id ? " is-active" : ""}`}
              style={{ background: c.bg, borderColor: c.border }}
              onClick={() => setActiveColor(c.id)}
              title={`切換劃記色：${c.label}`}
            >
              {c.label}
            </button>
          ))}
          <button type="button" className="btn btn-soft btn-sm" onClick={() => setShowPageNoteBox((v) => !v)}>
            + 本頁筆記
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setUseLegacyIframe((v) => !v)}
          >
            {useLegacyIframe ? "切換 PDF.js 劃記模式" : "切回 Google 原生預覽"}
          </button>
        </div>
      </div>

      {pendingSel ? (
        <div className="pdf-selection-bar">
          <div className="stack" style={{ gap: 6, flex: 1 }}>
            <div className="small">
              <strong>第 {pendingSel.pageNumber} 頁選取：</strong>「{pendingSel.quote.slice(0, 120)}{pendingSel.quote.length > 120 ? "…" : ""}」
            </div>
            <input
              className="input"
              placeholder="加上你的講義備註（可留空只存 Highlight）..."
              value={pendingNote}
              onChange={(e) => setPendingNote(e.target.value)}
            />
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={handleSaveSelection}>
              {saving ? "儲存中..." : "儲存劃記"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPendingSel(null)}>
              取消
            </button>
          </div>
        </div>
      ) : null}

      {showPageNoteBox ? (
        <form className="pdf-selection-bar" onSubmit={handleSavePageNote}>
          <div className="row" style={{ gap: 8, flex: 1, flexWrap: "wrap", alignItems: "center" }}>
            <label className="small row" style={{ gap: 4, alignItems: "center" }}>
              頁碼
              <input
                type="number"
                className="input"
                min={1}
                max={Math.max(1, pageCount || 999)}
                value={pageNoteNum}
                onChange={(e) => setPageNoteNum(Math.max(1, Number(e.target.value) || 1))}
                style={{ width: 72 }}
              />
            </label>
            <input
              className="input"
              style={{ flex: 1, minWidth: 200 }}
              placeholder="輸入本頁筆記或重點提醒..."
              value={pageNoteText}
              onChange={(e) => setPageNoteText(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !pageNoteText.trim()}>
            儲存筆記
          </button>
        </form>
      ) : null}

      <div className="pdf-split-layout">
        <div className="pdf-canvas-scroller">
          {useLegacyIframe ? (
            <iframe
              title={props.resource.title}
              src={embedUrl}
              style={{ width: "100%", height: "clamp(320px, 55dvh, 660px)", border: "1px solid var(--line)", borderRadius: "var(--radius-m)", background: "var(--surface)" }}
            />
          ) : loading ? (
            <div className="subcard" style={{ padding: 28, textAlign: "center" }}>
              透過 GAS 載入 PDF 講義中（繞過 iOS 第三方 Cookie 限制）...
            </div>
          ) : pdfDoc ? (
            <div className="pdf-pages-stack">
              {Array.from({ length: pageCount }, (_, i) => i + 1).map((pageNum) => (
                <PdfPageCanvas
                  key={pageNum}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  scale={scale}
                  annotations={resourceAnnotations.filter((a) => a.page_number === pageNum)}
                  activeAnnotationId={activeAnnotationId}
                  onSelectText={setPendingSel}
                  onFocusAnnotation={(id) => setActiveAnnotationId(id)}
                />
              ))}
            </div>
          ) : (
            <div className="subcard stack" style={{ padding: 24, gap: 10, textAlign: "center" }}>
              <div style={{ fontWeight: 700 }}>
                {loadError || (hasGasBridge ? "點擊重新載入或選擇本機 PDF" : "尚未設定 GAS Bridge URL（Demo 模式可選取本機 PDF 測試劃記）")}
              </div>
              <div className="small muted">
                {loadError
                  ? "請確認已在 Google Apps Script 更新並發佈新版 DriveBridge.gs（含 action=preview）。"
                  : "Live 模式請於 Admin 設定填寫 GAS Drive Bridge URL，即可在 iPad / iPhone 直接載入 Google Drive PDF 並劃記。"}
              </div>
              <div className="row" style={{ justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
                <label className="btn btn-soft btn-sm" style={{ cursor: "pointer" }}>
                  載入本機 PDF 預覽與劃記
                  <input
                    type="file"
                    accept="application/pdf"
                    hidden
                    onChange={(e) => void handleLocalPdfFile(e.target.files?.[0])}
                  />
                </label>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setUseLegacyIframe(true)}>
                  改用 Google 原生預覽
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="pdf-notes-sidebar">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 6 }}>
            <strong style={{ fontSize: 13 }}>劃記與筆記 ({resourceAnnotations.length})</strong>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={resourceAnnotations.length === 0}
              onClick={handleCopyDigest}
            >
              複製整理 MD
            </button>
          </div>
          {resourceAnnotations.length === 0 ? (
            <div className="small muted" style={{ padding: "12px 0" }}>
              在左側講義反白文字即可劃記並加入備註，所有紀錄會自動儲存到資料庫。
            </div>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              {resourceAnnotations.map((ann) => {
                const palette = getAnnotationColorStyle(ann.color);
                const canModify = canManageAll || ann.author_email.toLowerCase() === props.user.email.toLowerCase();
                const isEditing = editingId === ann.id;
                return (
                  <div
                    key={ann.id}
                    className={`pdf-note-card${activeAnnotationId === ann.id ? " is-active" : ""}`}
                    style={{ borderLeft: `3px solid ${palette.border}` }}
                    onClick={() => setActiveAnnotationId(ann.id)}
                  >
                    <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <span className="pill-tag">P.{ann.page_number} · {palette.label}</span>
                      <span className="small muted">{ann.author_name || ann.author_email}</span>
                    </div>
                    {ann.quote ? <blockquote className="pdf-note-quote">{ann.quote}</blockquote> : null}
                    {isEditing ? (
                      <div className="stack" style={{ gap: 6 }}>
                        <textarea
                          className="textarea"
                          rows={2}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                        />
                        <div className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingId("")}>
                            取消
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={async () => {
                              await props.onUpdateAnnotation(ann.id, { note: editDraft.trim() });
                              setEditingId("");
                            }}
                          >
                            儲存
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="small" style={{ whiteSpace: "pre-wrap" }}>
                        {ann.note || <span className="muted">（僅劃記重點）</span>}
                      </div>
                    )}
                    {canModify && !isEditing ? (
                      <div className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(ann.id);
                            setEditDraft(ann.note);
                          }}
                        >
                          編輯備註
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            void props.onDeleteAnnotation(ann.id);
                          }}
                        >
                          刪除
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
