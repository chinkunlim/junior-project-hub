/**
 * @file Parse meeting summaries and advisor feedback into structured numbered points.
 */
import { createLogger } from "../config/logger.ts";

const logger = createLogger("domain/meetingFormatting");

export interface ParsedNumberedPoints {
  readonly intro: string;
  readonly items: readonly string[];
}

/**
 * Normalize escaped `\n` sequences and split inline or multi-line numbered points (`1. ... 2. ...`).
 * @param rawText Raw meeting summary or advisor feedback text.
 * @returns Intro paragraph plus ordered list items (empty array when no numbered list is found).
 */
export function parseNumberedPoints(rawText: string): ParsedNumberedPoints {
  const normalized = String(rawText ?? "").replace(/\\n/g, "\n").trim();
  if (!normalized) return { intro: "", items: [] };

  const markerRegex = /(?:^|\n|\s)(\d+)\.\s+/g;
  const matches: Array<{ index: number; tokenStart: number; end: number; num: number }> = [];
  for (const m of normalized.matchAll(markerRegex)) {
    const full = m[0];
    const num = Number(m[1]);
    const idx = m.index ?? 0;
    const digitOffset = full.search(/\d/);
    matches.push({
      index: idx,
      tokenStart: idx + (digitOffset >= 0 ? digitOffset : 0),
      end: idx + full.length,
      num,
    });
  }

  if (matches.length < 2 && !(matches.length === 1 && matches[0].num === 1)) {
    return { intro: normalized, items: [] };
  }

  const intro = normalized.slice(0, matches[0].tokenStart).trim();
  const items = matches
    .map((cur, i) => {
      const nextStart = i + 1 < matches.length ? matches[i + 1].tokenStart : normalized.length;
      return normalized.slice(cur.end, nextStart).trim();
    })
    .filter(Boolean);

  logger.info("parsed meeting numbered points", { itemCount: items.length });
  return { intro, items };
}
