/**
 * @file Zero-dependency XSS-safe React renderer for Markdown blocks (headings, tables, lists, bold, code, links).
 */
import { parseInlineMarkdown, parseMarkdownBlocks, type MarkdownBlock } from "../../domain/markdownBlocks.ts";

/**
 * Render inline Markdown tokens (bold, inline code, safe external links) inside text spans.
 * @param props Inline text string.
 * @returns Inline JSX fragment.
 */
function InlineMarkdown(props: { readonly text: string }) {
  const tokens = parseInlineMarkdown(props.text);
  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.type === "bold") return <strong key={i}>{tok.text}</strong>;
        if (tok.type === "italic") return <em key={i}>{tok.text}</em>;
        if (tok.type === "code") {
          return (
            <code key={i} className="mono" style={{ fontSize: "0.9em", padding: "1px 4px", borderRadius: 4, background: "var(--surface-2)" }}>
              {tok.text}
            </code>
          );
        }
        if (tok.type === "link") {
          return (
            <a key={i} href={tok.href} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
              {tok.text}
            </a>
          );
        }
        return <span key={i}>{tok.text}</span>;
      })}
    </>
  );
}

/**
 * Render a single MarkdownBlock element with early returns.
 * @param block Parsed MarkdownBlock.
 * @param idx Block index key.
 * @param textClass CSS text class name.
 * @returns Block JSX element.
 */
function renderMarkdownBlock(block: MarkdownBlock, idx: number, textClass: string) {
  if (block.type === "hr") {
    return <hr key={idx} style={{ border: 0, borderTop: "1px solid var(--line)", margin: "4px 0" }} />;
  }
  if (block.type === "heading") {
    return (
      <div
        key={idx}
        style={{ fontWeight: 700, fontSize: block.level === 1 ? 16 : block.level === 2 ? 15 : 14, marginTop: idx === 0 ? 0 : 4 }}
      >
        <InlineMarkdown text={block.text} />
      </div>
    );
  }
  if (block.type === "table") {
    return (
      <div key={idx} className="table-wrap">
        <table className="clean-table" style={{ fontSize: 12.5 }}>
          <thead>
            <tr>{block.headers.map((h, hi) => <th key={hi}><InlineMarkdown text={h} /></th>)}</tr>
          </thead>
          <tbody>
            {block.rows.map((row, ri) => (
              <tr key={ri}>
                {block.headers.map((_, ci) => (
                  <td key={ci} style={{ verticalAlign: "top" }}><InlineMarkdown text={row[ci] ?? ""} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (block.type === "ul") {
    return (
      <ul key={idx} className={`meeting-bullet-list ${textClass}`} style={block.nested ? { marginLeft: 20 } : undefined}>
        {block.items.map((item, ii) => <li key={ii}><InlineMarkdown text={item} /></li>)}
      </ul>
    );
  }
  if (block.type === "ol") {
    return (
      <ol
        key={idx}
        start={block.start && block.start !== 1 ? block.start : undefined}
        className={`meeting-numbered-list ${textClass}`}
        style={block.nested ? { marginLeft: 20 } : undefined}
      >
        {block.items.map((item, ii) => <li key={ii}><InlineMarkdown text={item} /></li>)}
      </ol>
    );
  }
  return (
    <div key={idx} className={textClass} style={{ whiteSpace: "pre-line", lineHeight: 1.65 }}>
      <InlineMarkdown text={block.text} />
    </div>
  );
}

/**
 * Render Markdown text cleanly as structured React elements without `dangerouslySetInnerHTML`.
 * @param props Raw Markdown string and optional muted styling flag.
 * @returns Rendered Markdown container JSX.
 */
export function MarkdownContent(props: { readonly text: string; readonly muted?: boolean }) {
  const blocks = parseMarkdownBlocks(props.text);
  const textClass = props.muted ? "small muted" : "small";
  return <div className="stack" style={{ gap: 10 }}>{blocks.map((block, idx) => renderMarkdownBlock(block, idx, textClass))}</div>;
}
