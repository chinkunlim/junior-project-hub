/**
 * @file Textarea helper with cursor-aware `@nickname` floating autocomplete, keyboard navigation, and quick-insert chips.
 */
import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { MemberProfile } from "../../domain/types.ts";

interface MentionMatch {
  readonly query: string;
  readonly start: number;
  readonly end: number;
}

/**
 * Extract active `@token` query immediately before the current caret position.
 * @param text Full textarea value.
 * @param cursor Caret index within `text`.
 * @returns Mention match span and lowercase query, or null when inactive.
 */
function extractMentionAtCursor(text: string, cursor: number): MentionMatch | null {
  const before = text.slice(0, cursor);
  const m = /(?:^|\s)@([^\s@]{0,16})$/.exec(before);
  if (!m) return null;
  const query = m[1];
  return { query: query.toLowerCase(), start: cursor - query.length - 1, end: cursor };
}

/**
 * Render a textarea with floating `@mention` autocomplete (`↑/↓` + `Enter`/`Tab`) and one-click quick chips.
 * @param props Value, change handler, placeholder, member profiles, and optional row count.
 * @returns Mention-aware textarea wrapper JSX.
 */
export function MentionTextarea(props: {
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly placeholder: string;
  readonly members: readonly MemberProfile[];
  readonly rows?: number;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [cursor, setCursor] = useState(props.value.length);
  const [activeIdx, setActiveIdx] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  const activeMembers = props.members.filter((m) => m.is_active);
  const match = extractMentionAtCursor(props.value, cursor);
  const suggestions = match && !dismissed
    ? activeMembers
      .filter((m) => `${m.nickname} ${m.display_name} ${m.email}`.toLowerCase().includes(match.query))
      .slice(0, 6)
    : [];
  const safeIdx = suggestions.length ? Math.min(activeIdx, suggestions.length - 1) : 0;

  /**
   * Insert or complete `@nickname` at the active mention span or current caret position.
   * @param nickname Member nickname to insert.
   */
  const insertMention = (nickname: string) => {
    const el = textareaRef.current;
    const pos = el?.selectionStart ?? cursor;
    const liveMatch = extractMentionAtCursor(props.value, pos);
    const token = `@${nickname} `;
    const nextText = liveMatch
      ? `${props.value.slice(0, liveMatch.start)}${token}${props.value.slice(liveMatch.end)}`
      : `${props.value.slice(0, pos)}${pos > 0 && !/\s/.test(props.value[pos - 1]) ? " " : ""}${token}${props.value.slice(pos)}`;
    const nextCursor = liveMatch
      ? liveMatch.start + token.length
      : pos + (pos > 0 && !/\s/.test(props.value[pos - 1]) ? 1 : 0) + token.length;
    props.onChange(nextText);
    setCursor(nextCursor);
    setActiveIdx(0);
    setDismissed(false);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  /**
   * Handle keyboard navigation (`ArrowUp`, `ArrowDown`, `Enter`, `Tab`, `Escape`) while popover is open.
   * @param e Textarea keyboard event.
   */
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!suggestions.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      const picked = suggestions[safeIdx];
      insertMention(picked.nickname || picked.display_name);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setDismissed(true);
    }
  };

  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="mention-wrap">
        <textarea
          ref={textareaRef}
          className="textarea"
          style={{ minHeight: props.rows ? props.rows * 26 : 62 }}
          placeholder={props.placeholder}
          value={props.value}
          onKeyDown={onKeyDown}
          onClick={(e) => setCursor(e.currentTarget.selectionStart ?? props.value.length)}
          onKeyUp={(e) => setCursor(e.currentTarget.selectionStart ?? props.value.length)}
          onChange={(e) => {
            setCursor(e.target.selectionStart ?? e.target.value.length);
            setActiveIdx(0);
            setDismissed(false);
            props.onChange(e.target.value);
          }}
        />
        {suggestions.length > 0 ? (
          <div className="mention-popover" role="listbox" aria-label="快速提及成員">
            {suggestions.map((m, idx) => {
              const label = m.nickname || m.display_name;
              return (
                <button
                  key={m.email}
                  type="button"
                  role="option"
                  aria-selected={idx === safeIdx}
                  className={`mention-option${idx === safeIdx ? " active" : ""}`}
                  onMouseDown={(e) => { e.preventDefault(); insertMention(label); }}
                >
                  <span>@{label}</span>
                  <span className="small muted">{m.display_name}</span>
                </button>
              );
            })}
            <div className="mention-hint">↑↓ 切換 · Enter / Tab 補全 · Esc 關閉</div>
          </div>
        ) : null}
      </div>
      {activeMembers.length > 0 ? (
        <div className="mention-quick-row">
          <span className="small muted">快速 @：</span>
          {activeMembers.map((m) => {
            const label = m.nickname || m.display_name;
            return (
              <button key={m.email} type="button" className="mention-quick-btn" onClick={() => insertMention(label)}>
                @{label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
