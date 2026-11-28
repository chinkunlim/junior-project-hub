/**
 * @file Single PDF.js page renderer with Retina canvas, selectable TextLayer, and normalized highlight overlays.
 */
import { useEffect, useRef, useState } from "react";
import { TextLayer, type PDFDocumentProxy } from "pdfjs-dist";
import { createLogger } from "../../../config/logger.ts";
import { normalizeClientRects } from "../../../domain/pdfAnnotations.ts";
import type { AnnotationColor, NormalizedRect, ResourceAnnotation } from "../../../domain/types.ts";

const logger = createLogger("ui/PdfPageCanvas");

export const HIGHLIGHT_COLORS: ReadonlyArray<{
  readonly id: AnnotationColor;
  readonly label: string;
  readonly bg: string;
  readonly border: string;
}> = [
  { id: "yellow", label: "重點黃", bg: "rgba(250, 204, 21, 0.36)", border: "#eab308" },
  { id: "mint", label: "筆記綠", bg: "rgba(52, 211, 153, 0.32)", border: "#10b981" },
  { id: "sky", label: "參考藍", bg: "rgba(56, 189, 248, 0.32)", border: "#0284c7" },
  { id: "rose", label: "疑問紅", bg: "rgba(251, 113, 133, 0.32)", border: "#e11d48" },
];

export interface PendingSelection {
  readonly pageNumber: number;
  readonly quote: string;
  readonly rects: readonly NormalizedRect[];
}

/**
 * Look up highlight fill and border CSS colors by AnnotationColor ID.
 * @param colorId Annotation color token.
 * @returns Color style pair.
 */
export function getAnnotationColorStyle(colorId: AnnotationColor): {
  readonly bg: string;
  readonly border: string;
  readonly label: string;
} {
  return HIGHLIGHT_COLORS.find((c) => c.id === colorId) ?? HIGHLIGHT_COLORS[0];
}

/**
 * Render a single PDF page canvas, selectable TextLayer, and interactive highlight overlays.
 * @param props PDF document, page number, zoom scale, saved annotations, and callbacks.
 * @returns Rendered PDF page container.
 */
export function PdfPageCanvas(props: {
  readonly pdfDoc: PDFDocumentProxy;
  readonly pageNumber: number;
  readonly scale: number;
  readonly annotations: readonly ResourceAnnotation[];
  readonly activeAnnotationId: string;
  readonly onSelectText: (sel: PendingSelection) => void;
  readonly onFocusAnnotation: (id: string) => void;
}) {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState<{ readonly w: number; readonly h: number }>({ w: 600, h: 800 });

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;

    /**
     * Render PDF page bitmap and text layer into DOM refs.
     */
    const renderPage = async () => {
      const page = await props.pdfDoc.getPage(props.pageNumber);
      if (cancelled) return;
      const viewport = page.getViewport({ scale: props.scale });
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      setDims({ w: viewport.width, h: viewport.height });

      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      renderTask = page.render({ canvasContext: ctx, viewport, canvas });
      await (renderTask as unknown as { promise: Promise<void> }).promise;
      if (cancelled) return;

      const textHost = textLayerRef.current;
      if (textHost) {
        textHost.innerHTML = "";
        textHost.style.setProperty("--total-scale-factor", String(viewport.scale));
        const textContent = await page.getTextContent();
        if (cancelled) return;
        const textLayer = new TextLayer({
          textContentSource: textContent,
          container: textHost,
          viewport,
        });
        await textLayer.render();
      }
    };

    void renderPage().catch((err) => {
      if (!cancelled && String((err as Error)?.name || "") !== "RenderingCancelledException") {
        logger.warn(`PDF page ${props.pageNumber} render warning: ${String(err)}`);
      }
    });

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // Ignore cancellation errors on unmount/zoom change.
      }
    };
  }, [props.pdfDoc, props.pageNumber, props.scale]);

  /**
   * Capture browser text selection on mouseup or touchend and emit normalized page rects.
   */
  const handleCaptureSelection = () => {
    const sel = window.getSelection();
    const pageEl = pageRef.current;
    if (!sel || sel.isCollapsed || !pageEl || sel.rangeCount === 0) return;
    const text = sel.toString().trim();
    if (!text) return;
    const range = sel.getRangeAt(0);
    if (!pageEl.contains(range.commonAncestorContainer)) return;
    const pageBox = pageEl.getBoundingClientRect();
    const rects = normalizeClientRects(Array.from(range.getClientRects()), pageBox);
    if (rects.length > 0) {
      props.onSelectText({ pageNumber: props.pageNumber, quote: text, rects });
    }
  };

  return (
    <div
      ref={pageRef}
      className="pdf-page-frame"
      style={{ width: dims.w, height: dims.h, ["--total-scale-factor" as string]: props.scale }}
      onMouseUp={handleCaptureSelection}
      onTouchEnd={() => { setTimeout(handleCaptureSelection, 80); }}
    >
      <canvas ref={canvasRef} className="pdf-page-canvas" />
      <div className="pdf-highlight-layer" aria-hidden="true">
        {props.annotations.map((ann) => {
          const palette = getAnnotationColorStyle(ann.color);
          const isFocused = props.activeAnnotationId === ann.id;
          return ann.rects.map((r, idx) => (
            <button
              key={`${ann.id}-${idx}`}
              type="button"
              className={`pdf-highlight-rect${isFocused ? " is-focused" : ""}`}
              title={ann.note || ann.quote || "點擊檢視筆記"}
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.w * 100}%`,
                height: `${r.h * 100}%`,
                background: palette.bg,
                borderBottom: `2px solid ${palette.border}`,
              }}
              onClick={() => props.onFocusAnnotation(ann.id)}
            />
          ));
        })}
      </div>
      <div ref={textLayerRef} className="textLayer pdf-text-layer" />
      <span className="pdf-page-badge">P.{props.pageNumber}</span>
    </div>
  );
}
