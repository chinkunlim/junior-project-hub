/**
 * @file Pure domain helpers for PDF annotation coordinate normalization and Markdown study digest export.
 */
import { createLogger } from "../config/logger.ts";
import type { AnnotationColor, NormalizedRect, ResourceAnnotation } from "./types.ts";

const logger = createLogger("domain/pdfAnnotations");

export interface RawClientRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const COLOR_LABELS: Record<AnnotationColor, string> = {
  yellow: "重點黃",
  mint: "筆記綠",
  sky: "參考藍",
  rose: "疑問紅",
};

/**
 * Clamp a numeric value to the `[0, 1]` inclusive range and round to 4 decimals.
 * @param val Raw ratio value.
 * @returns Clamped normalized coordinate.
 */
function clampUnit(val: number): number {
  const clamped = Math.max(0, Math.min(1, val));
  return Math.round(clamped * 10000) / 10000;
}

/**
 * Normalize DOM selection bounding rectangles relative to a PDF page container box.
 * @param rects Array of DOM selection client rectangles.
 * @param pageBox Bounding box of the rendered PDF page element.
 * @returns Filtered array of `[0..1]` normalized rectangles.
 */
export function normalizeClientRects(
  rects: readonly RawClientRect[],
  pageBox: RawClientRect,
): NormalizedRect[] {
  if (!pageBox || pageBox.width <= 0 || pageBox.height <= 0) {
    logger.warn("normalizeClientRects called with invalid pageBox dimensions");
    return [];
  }
  const out: NormalizedRect[] = [];
  for (const r of rects) {
    if (r.width <= 1 || r.height <= 1) continue;
    out.push({
      x: clampUnit((r.left - pageBox.left) / pageBox.width),
      y: clampUnit((r.top - pageBox.top) / pageBox.height),
      w: clampUnit(r.width / pageBox.width),
      h: clampUnit(r.height / pageBox.height),
    });
  }
  return out;
}

/**
 * Format a resource's PDF highlights and notes into a page-grouped Markdown digest for study organization.
 * @param resourceTitle Display title of the PDF resource.
 * @param annotations List of ResourceAnnotation records for this resource.
 * @returns Formatted Markdown string.
 */
export function buildAnnotationDigestMarkdown(
  resourceTitle: string,
  annotations: readonly ResourceAnnotation[],
): string {
  const sorted = [...annotations].sort((a, b) => {
    if (a.page_number !== b.page_number) return a.page_number - b.page_number;
    return a.created_at.localeCompare(b.created_at);
  });
  const lines: string[] = [`# ${resourceTitle} — 劃記與筆記整理`, ""];
  if (sorted.length === 0) {
    lines.push("_尚無劃記或筆記。_");
    return lines.join("\n");
  }
  let currentPage = -1;
  for (const item of sorted) {
    if (item.page_number !== currentPage) {
      currentPage = item.page_number;
      lines.push(`## 第 ${currentPage} 頁`, "");
    }
    const colorLabel = COLOR_LABELS[item.color] ?? item.color;
    const author = item.author_name || item.author_email || "組員";
    if (item.quote.trim()) {
      lines.push(`> ${item.quote.trim().replace(/\n+/g, "\n> ")}`);
    }
    const noteText = item.note.trim() || (item.kind === "highlight" ? "（僅劃記重點）" : "");
    lines.push(`- **[${colorLabel}]** ${noteText} _(${author})_`, "");
  }
  return lines.join("\n");
}
