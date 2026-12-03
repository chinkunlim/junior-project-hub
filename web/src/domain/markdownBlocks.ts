/**
 * @file Zero-dependency, XSS-safe Markdown block and inline token parser for meeting notes and summaries.
 */
import { createLogger } from "../config/logger.ts";
import { isSafeHttpUrl } from "./driveUrl.ts";
import { parseNumberedPoints } from "./meetingFormatting.ts";

const logger = createLogger("domain/markdownBlocks");

export type MarkdownBlock =
  | { readonly type: "heading"; readonly level: 1 | 2 | 3; readonly text: string }
  | { readonly type: "table"; readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] }
  | { readonly type: "ul"; readonly items: readonly string[]; readonly nested?: boolean }
  | { readonly type: "ol"; readonly items: readonly string[]; readonly start?: number; readonly nested?: boolean }
  | { readonly type: "hr" }
  | { readonly type: "paragraph"; readonly text: string };

export type InlineToken =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "bold"; readonly text: string }
  | { readonly type: "italic"; readonly text: string }
  | { readonly type: "code"; readonly text: string }
  | { readonly type: "link"; readonly text: string; readonly href: string };

const TABLE_SEP_RE = /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*(?::?-{3,}:?\s*\|?)?\s*$/;

/**
 * Split a Markdown pipe-table row into trimmed cell strings.
 * @param line Raw table row line.
 * @returns Cell values array.
 */
function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

/**
 * Append a block to `out`, merging consecutive `ul` or `ol` blocks into a single list.
 * @param out Output MarkdownBlock array.
 * @param block Block to append.
 */
function appendBlock(out: MarkdownBlock[], block: MarkdownBlock): void {
  const prev = out[out.length - 1];
  if (prev && prev.type === "ol" && block.type === "ol" && Boolean(prev.nested) === Boolean(block.nested)) {
    out[out.length - 1] = { ...prev, items: [...prev.items, ...block.items] };
    return;
  }
  if (prev && prev.type === "ul" && block.type === "ul" && Boolean(prev.nested) === Boolean(block.nested)) {
    out[out.length - 1] = { ...prev, items: [...prev.items, ...block.items] };
    return;
  }
  out.push(block);
}

/**
 * Parse a paragraph block, extracting inline numbered lists (`1. ... 2. ...`) if present.
 * @param paraLines Accumulated paragraph lines.
 * @param out Output block array.
 */
function flushParagraph(paraLines: string[], out: MarkdownBlock[]): void {
  if (paraLines.length === 0) return;
  const clean = paraLines.join("\n").trim();
  paraLines.length = 0;
  if (!clean) return;
  const parsed = parseNumberedPoints(clean);
  if (parsed.items.length > 0) {
    if (parsed.intro) appendBlock(out, { type: "paragraph", text: parsed.intro });
    appendBlock(out, { type: "ol", items: parsed.items });
    return;
  }
  appendBlock(out, { type: "paragraph", text: clean });
}

/**
 * Consume a GFM pipe table starting at `startIdx`.
 * @param lines Split Markdown lines.
 * @param startIdx Index of table header row.
 * @returns Parsed table block and last consumed line index.
 */
function consumeTableBlock(lines: readonly string[], startIdx: number): { readonly block: MarkdownBlock; readonly endIdx: number } {
  const headers = splitTableCells(lines[startIdx]);
  const rows: string[][] = [];
  let idx = startIdx + 2;
  while (idx < lines.length && lines[idx].trim().includes("|") && lines[idx].trim() !== "") {
    rows.push(splitTableCells(lines[idx]));
    idx += 1;
  }
  return { block: { type: "table", headers, rows }, endIdx: idx - 1 };
}

/**
 * Check whether a trimmed line starts a new Markdown block rather than continuing a list item.
 * @param trimmed Trimmed line string.
 * @returns True if the line starts a heading, rule, list item, or table.
 */
function isBlockBoundary(trimmed: string): boolean {
  return !trimmed
    || /^(?:-{3,}|\*{3,})$/.test(trimmed)
    || /^#{1,3}\s+/.test(trimmed)
    || /^[-*]\s+/.test(trimmed)
    || /^\d+\.\s+/.test(trimmed)
    || trimmed.startsWith("|");
}

/**
 * Consume consecutive list items matching `itemPattern`, merging continuation lines (like Q&A answers) into the item.
 * @param lines Split Markdown lines.
 * @param startIdx Index of first list item.
 * @param itemPattern Regex matching list marker prefix.
 * @returns List items array and last consumed line index.
 */
function consumeListItems(lines: readonly string[], startIdx: number, itemPattern: RegExp): { readonly items: string[]; readonly endIdx: number } {
  const items: string[] = [];
  let idx = startIdx;
  while (idx < lines.length && itemPattern.test(lines[idx].trim())) {
    let text = lines[idx].trim().replace(itemPattern, "");
    idx += 1;
    while (idx < lines.length && !isBlockBoundary(lines[idx].trim())) {
      text = `${text} ${lines[idx].trim()}`;
      idx += 1;
    }
    items.push(text);
  }
  return { items, endIdx: idx - 1 };
}

/**
 * Parse Markdown text into structured blocks (headings, GFM tables, lists, rules, paragraphs).
 * @param rawText Raw Markdown or prose string (supports escaped `\n`).
 * @returns Ordered MarkdownBlock array.
 */
export function parseMarkdownBlocks(rawText: string): MarkdownBlock[] {
  const normalized = String(rawText ?? "").replace(/\\n/g, "\n").replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const blocks: MarkdownBlock[] = [];
  const paraLines: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) { flushParagraph(paraLines, blocks); continue; }
    if (/^(?:-{3,}|\*{3,})$/.test(trimmed)) { flushParagraph(paraLines, blocks); blocks.push({ type: "hr" }); continue; }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph(paraLines, blocks);
      blocks.push({ type: "heading", level: headingMatch[1].length as 1 | 2 | 3, text: headingMatch[2].trim() });
      continue;
    }

    if (trimmed.includes("|") && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1].trim())) {
      flushParagraph(paraLines, blocks);
      const res = consumeTableBlock(lines, i);
      blocks.push(res.block);
      i = res.endIdx;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      flushParagraph(paraLines, blocks);
      const nested = lines[i].search(/\S/) >= 2;
      const res = consumeListItems(lines, i, /^[-*]\s+/);
      appendBlock(blocks, { type: "ul", items: res.items, nested });
      i = res.endIdx;
      continue;
    }

    const olMatch = trimmed.match(/^(\d+)\.\s+/);
    if (olMatch) {
      flushParagraph(paraLines, blocks);
      const nested = lines[i].search(/\S/) >= 2;
      const start = Number(olMatch[1]) || 1;
      const res = consumeListItems(lines, i, /^\d+\.\s+/);
      appendBlock(blocks, { type: "ol", items: res.items, start, nested });
      i = res.endIdx;
      continue;
    }

    paraLines.push(lines[i]);
  }

  flushParagraph(paraLines, blocks);
  logger.info("parsed Markdown blocks", { count: blocks.length });
  return blocks;
}

/**
 * Parse inline Markdown (`**bold**`, `` `code` ``, `[label](url)`) into safe JSX-renderable tokens.
 * @param text Raw inline text string.
 * @returns Array of InlineToken objects.
 */
export function parseInlineMarkdown(text: string): InlineToken[] {
  const input = String(text ?? "");
  if (!input) return [];
  const tokens: InlineToken[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;

  for (const match of input.matchAll(pattern)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) tokens.push({ type: "text", text: input.slice(lastIndex, idx) });
    const raw = match[0];
    if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push({ type: "bold", text: raw.slice(2, -2) });
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      tokens.push({ type: "italic", text: raw.slice(1, -1) });
    } else if (raw.startsWith("`") && raw.endsWith("`")) {
      tokens.push({ type: "code", text: raw.slice(1, -1) });
    } else {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeHttpUrl(linkMatch[2])) {
        tokens.push({ type: "link", text: linkMatch[1], href: linkMatch[2].trim() });
      } else {
        tokens.push({ type: "text", text: linkMatch ? linkMatch[1] : raw });
      }
    }
    lastIndex = idx + raw.length;
  }

  if (lastIndex < input.length) tokens.push({ type: "text", text: input.slice(lastIndex) });
  return tokens;
}
