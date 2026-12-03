/**
 * @file PDF viewer shell: Google native preview by default, with a lazily loaded PDF.js select-to-quote mode.
 * Refs: ISSUE-005 — pdfjs-dist (~450 KB JS; text-layer CSS trimmed to ~3 KB) is split out so the Resources page opens fast on phones.
 */
import { lazy, startTransition, Suspense, useState } from "react";
import { createLogger } from "../../../config/logger.ts";
import { toDriveEmbedUrl } from "../../../domain/driveUrl.ts";
import type { ProjectSettings, ResourceItem } from "../../../domain/types.ts";
import type { PdfTextSelection } from "./PdfJsQuotePane.tsx";

const logger = createLogger("ui/PdfQuoteViewer");

const PdfJsQuotePane = lazy(() => import("./PdfJsQuotePane.tsx").then((m) => ({ default: m.PdfJsQuotePane })));

/**
 * Render a PDF resource with Google native preview by default and an optional PDF.js select-to-quote mode.
 * Mount with `key={resource.id}` so switching resources resets to native preview.
 * @param props Resource, project settings, and a callback receiving the quoted selection.
 * @returns PDF viewer JSX.
 */
export function PdfQuoteViewer(props: {
  readonly resource: ResourceItem;
  readonly settings: ProjectSettings;
  readonly onQuote: (sel: PdfTextSelection) => void;
}) {
  const [useNative, setUseNative] = useState(true);

  /**
   * Toggle between Google native preview and PDF.js quote mode.
   */
  const toggleMode = () => {
    logger.info(`switching PDF view to ${useNative ? "PDF.js quote mode" : "native preview"}`);
    startTransition(() => {
      setUseNative((v) => !v);
    });
  };

  return (
    <div className="pdf-workspace">
      <div className="pdf-toolbar">
        <span className="eyebrow">{useNative ? "Google 原生預覽" : "選字引用模式"}</span>
        <button type="button" className="btn btn-soft btn-sm pdf-mode-toggle" onClick={toggleMode}>
          {useNative ? "切換選字引用模式" : "切回 Google 原生預覽"}
        </button>
      </div>
      {useNative ? (
        <iframe title={props.resource.title} src={toDriveEmbedUrl(props.resource.url)} className="resource-preview-frame" />
      ) : (
        <Suspense fallback={<div className="subcard" style={{ padding: 28, textAlign: "center" }}>載入選字引用模式中...</div>}>
          <PdfJsQuotePane resource={props.resource} settings={props.settings} onQuote={props.onQuote} onUseNative={() => setUseNative(true)} />
        </Suspense>
      )}
    </div>
  );
}
