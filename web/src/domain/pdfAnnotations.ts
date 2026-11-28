/**
 * @file Pure domain helpers for resource quote-notes: quote text cleanup, note input building, and Markdown study digest export.
 */
import { createLogger } from "../config/logger.ts";
import type { AnnotationColor, NormalizedRect, ResourceAnnotation } from "./types.ts";

const logger = createLogger("domain/pdfAnnotations");

/** Default maximum stored quote length (characters) before truncation. */
export const MAX_QUOTE_LENGTH = 1000;

export interface QuoteNoteDraft {
  readonly resourceId: string;
  readonly pageNumber: number;
  readonly quote: string;
  readonly note: string;
}

export interface QuoteNoteInput {
  readonly resource_id: string;
  readonly page_number: number;
  readonly kind: "note";
  readonly color: AnnotationColor;
  readonly quote: string;
  readonly note: string;
  readonly rects: readonly NormalizedRect[];
}

/**
 * Clean a selected or pasted quote: collapse PDF.js line breaks/tabs into single spaces, trim, and truncate.
 * @param raw Raw selected or pasted text.
 * @param maxLength Maximum characters to keep before appending an ellipsis.
 * @returns Normalized quote string (empty string when input is blank).
 */
export function normalizeQuoteText(raw: string, maxLength = MAX_QUOTE_LENGTH): string {
  const collapsed = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLength) return collapsed;
  return `${collapsed.slice(0, maxLength)}…`;
}

/**
 * Build a validated `note`-kind annotation payload from a quote + note draft.
 * @param draft Resource ID, page number, optional quote, and optional note text.
 * @returns Annotation create payload with empty rects and default color.
 * @throws Error when both quote and note are blank.
 */
export function buildQuoteNoteInput(draft: QuoteNoteDraft): QuoteNoteInput {
  const quote = normalizeQuoteText(draft.quote);
  const note = String(draft.note ?? "").trim();
  if (!quote && !note) {
    logger.warn("buildQuoteNoteInput rejected empty quote and note");
    throw new Error("請至少填寫引用或筆記其中一項。");
  }
  const page = Number.isFinite(draft.pageNumber) ? Math.max(1, Math.floor(draft.pageNumber)) : 1;
  return {
    resource_id: draft.resourceId,
    page_number: page,
    kind: "note",
    color: "yellow",
    quote,
    note,
    rects: [],
  };
}

/**
 * Format a resource's quotes and notes into a page-grouped Markdown digest for study organization.
 * @param resourceTitle Display title of the resource.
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
  const lines: string[] = [`# ${resourceTitle} — 引用與筆記整理`, ""];
  if (sorted.length === 0) {
    lines.push("_尚無引用或筆記。_");
    return lines.join("\n");
  }
  let currentPage = -1;
  for (const item of sorted) {
    if (item.page_number !== currentPage) {
      currentPage = item.page_number;
      lines.push(`## 第 ${currentPage} 頁`, "");
    }
    const author = item.author_name || item.author_email || "組員";
    if (item.quote.trim()) {
      lines.push(`> ${item.quote.trim().replace(/\n+/g, "\n> ")}`);
    }
    const noteText = item.note.trim() || "（僅引用）";
    lines.push(`- ${noteText} _(${author})_`, "");
  }
  return lines.join("\n");
}
