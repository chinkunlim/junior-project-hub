/**
 * @file Single PDF.js page renderer with Retina canvas and selectable TextLayer (selection is read by the parent viewer via `data-page`).
 */
import { useEffect, useRef, useState } from "react";
import { TextLayer, type PDFDocumentProxy } from "pdfjs-dist";
import { createLogger } from "../../../config/logger.ts";

const logger = createLogger("ui/PdfPageCanvas");

/**
 * Render a single PDF page canvas and selectable TextLayer.
 * @param props PDF document, page number, and zoom scale.
 * @returns Rendered PDF page container.
 */
export function PdfPageCanvas(props: {
  readonly pdfDoc: PDFDocumentProxy;
  readonly pageNumber: number;
  readonly scale: number;
}) {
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

  return (
    <div
      className="pdf-page-frame"
      data-page={props.pageNumber}
      style={{ width: dims.w, height: dims.h, ["--total-scale-factor" as string]: props.scale }}
    >
      <canvas ref={canvasRef} className="pdf-page-canvas" />
      <div ref={textLayerRef} className="textLayer pdf-text-layer" />
      <span className="pdf-page-badge">P.{props.pageNumber}</span>
    </div>
  );
}
