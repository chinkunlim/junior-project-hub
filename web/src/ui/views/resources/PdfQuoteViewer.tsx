/**
 * @file PDF viewer with Google native preview (default) and a PDF.js select-to-quote mode loaded through the GAS Drive Bridge.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import "pdfjs-dist/web/pdf_viewer.css";
import { fetchDriveFilePreview } from "../../../adapters/driveBridge.ts";
import { createLogger } from "../../../config/logger.ts";
import { extractDriveFileId, toDriveEmbedUrl } from "../../../domain/driveUrl.ts";
import { normalizeQuoteText } from "../../../domain/pdfAnnotations.ts";
import type { ProjectSettings, ResourceItem } from "../../../domain/types.ts";
import { PdfPageCanvas } from "./PdfPageCanvas.tsx";

GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const logger = createLogger("ui/PdfQuoteViewer");

/** Debounce for `selectionchange`, so iOS selection-handle drags settle before we read the text. */
const SELECTION_DEBOUNCE_MS = 250;

export interface PdfTextSelection {
  readonly quote: string;
  readonly pageNumber: number;
}

/**
 * Read the current window selection and map it to a PDF page inside the given container.
 * @param container PDF pages container element.
 * @returns Quote and page number, or null when nothing inside the container is selected.
 */
function readPdfSelection(container: HTMLElement): PdfTextSelection | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const startNode = sel.getRangeAt(0).startContainer;
  const startEl = startNode instanceof Element ? startNode : startNode.parentElement;
  const pageEl = startEl?.closest<HTMLElement>("[data-page]");
  if (!pageEl || !container.contains(pageEl)) return null;
  const quote = normalizeQuoteText(sel.toString());
  if (!quote) return null;
  return { quote, pageNumber: Number(pageEl.dataset.page) || 1 };
}

/**
 * Track the latest non-empty PDF text selection via debounced `selectionchange` (works for mouse, touch, and iOS handles).
 * A collapsed selection does not clear the result, so tapping the quote button (which collapses it on iOS) still works.
 * @param containerRef Ref to the PDF pages container.
 * @param enabled Whether the PDF.js view is active.
 * @returns Tuple of the latest selection and a clear function.
 */
function usePdfSelection(
  containerRef: React.RefObject<HTMLDivElement | null>,
  enabled: boolean,
): readonly [PdfTextSelection | null, () => void] {
  const [selection, setSelection] = useState<PdfTextSelection | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    /**
     * Debounced selectionchange handler that stores a new non-empty selection.
     */
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const host = containerRef.current;
        const next = host ? readPdfSelection(host) : null;
        if (next) setSelection(next);
      }, SELECTION_DEBOUNCE_MS);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
    };
  }, [containerRef, enabled]);

  return [selection, () => setSelection(null)] as const;
}

/**
 * Load a Drive PDF through the GAS bridge into a PDF.js document while the PDF.js mode is active.
 * @param settings Project settings holding the GAS bridge URL.
 * @param fileId Drive file ID (empty disables loading).
 * @param active Whether PDF.js mode is active.
 * @returns Loaded document, loading flag, error message, and a setter for locally loaded documents.
 */
function useGasPdfDocument(settings: ProjectSettings, fileId: string, active: boolean) {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const hasGasBridge = Boolean((settings.gas_bridge_url || "").trim());

  useEffect(() => {
    if (!active || !hasGasBridge || !fileId) return undefined;
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;
    /**
     * Fetch the PDF bytes via GAS and open them with PDF.js.
     */
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const payload = await fetchDriveFilePreview(settings, fileId);
        if (cancelled) return;
        loadedDoc = await getDocument({ data: payload.bytes }).promise;
        if (!cancelled) setPdfDoc(loadedDoc);
      } catch (err) {
        logger.warn(`GAS PDF load failed for ${fileId}: ${String(err)}`);
        if (!cancelled) setLoadError((err as Error).message || "無法透過 GAS 載入 PDF 預覽");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
      if (loadedDoc) void (loadedDoc as unknown as { destroy?: () => Promise<void> }).destroy?.();
    };
  }, [settings, fileId, hasGasBridge, active]);

  return { pdfDoc, setPdfDoc, loading, loadError, setLoadError, hasGasBridge };
}

/**
 * Render the floating bar that turns the current PDF selection into a quote for the notes panel.
 * @param props Current selection, quote callback, and cancel callback.
 * @returns Selection bar JSX.
 */
function QuoteSelectionBar(props: {
  readonly selection: PdfTextSelection;
  readonly onQuote: () => void;
  readonly onCancel: () => void;
}) {
  const { quote, pageNumber } = props.selection;
  return (
    <div className="pdf-selection-bar">
      <div className="small" style={{ flex: 1 }}>
        <strong>第 {pageNumber} 頁選取：</strong>「{quote.slice(0, 120)}{quote.length > 120 ? "…" : ""}」
      </div>
      <div className="row" style={{ gap: 6 }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={props.onQuote}>引用並寫筆記</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={props.onCancel}>取消</button>
      </div>
    </div>
  );
}

/**
 * Render the empty/error state of PDF.js mode with a local-PDF picker and a way back to native preview.
 * @param props Error message, bridge availability, local file handler, and switch-back callback.
 * @returns Empty-state JSX.
 */
function PdfEmptyState(props: {
  readonly loadError: string | null;
  readonly hasGasBridge: boolean;
  readonly onLocalFile: (file: File | undefined) => void;
  readonly onUseNative: () => void;
}) {
  return (
    <div className="subcard stack" style={{ padding: 24, gap: 10, textAlign: "center" }}>
      <div style={{ fontWeight: 700 }}>
        {props.loadError || (props.hasGasBridge ? "點擊重新載入或選擇本機 PDF" : "尚未設定 GAS Bridge URL（Demo 模式可選取本機 PDF 測試引用）")}
      </div>
      <div className="small muted">
        {props.loadError
          ? "請確認已在 Google Apps Script 更新並發佈新版 DriveBridge.gs（含 action=preview）。"
          : "Live 模式請於 Admin 設定填寫 GAS Drive Bridge URL，即可選取 PDF 文字引用到筆記。"}
      </div>
      <div className="row" style={{ justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
        <label className="btn btn-soft btn-sm" style={{ cursor: "pointer" }}>
          載入本機 PDF
          <input type="file" accept="application/pdf" hidden onChange={(e) => props.onLocalFile(e.target.files?.[0])} />
        </label>
        <button type="button" className="btn btn-ghost btn-sm" onClick={props.onUseNative}>改用 Google 原生預覽</button>
      </div>
    </div>
  );
}

/**
 * Render a PDF resource with Google native preview by default and an optional PDF.js select-to-quote mode.
 * @param props Resource, project settings, and a callback receiving the quoted selection.
 * @returns PDF viewer JSX.
 */
export function PdfQuoteViewer(props: {
  readonly resource: ResourceItem;
  readonly settings: ProjectSettings;
  readonly onQuote: (sel: PdfTextSelection) => void;
}) {
  const [useNative, setUseNative] = useState(true);
  const [scale, setScale] = useState(1.1);
  const pagesRef = useRef<HTMLDivElement | null>(null);
  const fileId = useMemo(() => extractDriveFileId(props.resource.url), [props.resource.url]);
  const pdf = useGasPdfDocument(props.settings, fileId, !useNative);
  const [selection, clearSelection] = usePdfSelection(pagesRef, !useNative && Boolean(pdf.pdfDoc));
  const pageCount = pdf.pdfDoc?.numPages ?? 0;

  useEffect(() => {
    setUseNative(true);
    pdf.setPdfDoc(null);
    clearSelection();
  }, [props.resource.id]);

  /**
   * Open a local PDF file with PDF.js for offline/demo quoting.
   * @param file Local PDF File object.
   */
  const handleLocalFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const doc = await getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      pdf.setPdfDoc(doc);
      setUseNative(false);
    } catch (err) {
      pdf.setLoadError(`無法讀取本機 PDF：${(err as Error).message}`);
    }
  };

  /**
   * Send the current selection to the notes panel and clear it.
   */
  const handleQuote = () => {
    if (!selection) return;
    props.onQuote(selection);
    window.getSelection()?.removeAllRanges();
    clearSelection();
  };

  return (
    <div className="pdf-workspace">
      <div className="pdf-toolbar">
        <div className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span className="eyebrow">{useNative ? "Google 原生預覽" : "選字引用模式"}</span>
          {!useNative && pageCount > 0 ? <span className="pill-tag">共 {pageCount} 頁</span> : null}
          {!useNative ? (
            <div className="row" style={{ gap: 4 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}>−</button>
              <span className="mono small">{Math.round(scale * 100)}%</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setScale((s) => Math.min(2.2, +(s + 0.15).toFixed(2)))}>+</button>
            </div>
          ) : null}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setUseNative((v) => !v)}>
          {useNative ? "切換選字引用模式" : "切回 Google 原生預覽"}
        </button>
      </div>
      {selection ? <QuoteSelectionBar selection={selection} onQuote={handleQuote} onCancel={clearSelection} /> : null}
      <div className="pdf-canvas-scroller">
        {useNative ? (
          <iframe title={props.resource.title} src={toDriveEmbedUrl(props.resource.url)} className="resource-preview-frame" />
        ) : pdf.loading ? (
          <div className="subcard" style={{ padding: 28, textAlign: "center" }}>透過 GAS 載入 PDF 中...</div>
        ) : pdf.pdfDoc ? (
          <div className="pdf-pages-stack" ref={pagesRef}>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
              <PdfPageCanvas key={n} pdfDoc={pdf.pdfDoc as PDFDocumentProxy} pageNumber={n} scale={scale} />
            ))}
          </div>
        ) : (
          <PdfEmptyState loadError={pdf.loadError} hasGasBridge={pdf.hasGasBridge}
            onLocalFile={(f) => void handleLocalFile(f)} onUseNative={() => setUseNative(true)} />
        )}
      </div>
      {!useNative && pdf.pdfDoc ? (
        <div className="small muted">選取文字後（手機可長按並拖曳選取範圍），點「引用並寫筆記」即會帶入右側筆記欄。</div>
      ) : null}
    </div>
  );
}
