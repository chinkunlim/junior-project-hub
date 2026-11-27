/**
 * @file Textarea / input helper with inline `@nickname` autocomplete popover for active team members.
 */
import type { MemberProfile } from "../../domain/types.ts";

/**
 * Extract active trailing `@token` query from text if user is typing a mention.
 * @param text Current input string.
 * @returns Matching query after `@` or null when not actively typing a mention.
 */
function extractMentionToken(text: string): string | null {
  const m = /(?:^|\s)@([^\s@]{0,16})$/.exec(text);
  return m ? m[1].toLowerCase() : null;
}

/**
 * Render a textarea with floating `@mention` member suggestion pills triggered when typing `@`.
 * @param props Value, change handler, placeholder, member profiles, and optional single-line mode.
 * @returns Mention-aware input wrapper JSX.
 */
export function MentionTextarea(props: {
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly placeholder: string;
  readonly members: readonly MemberProfile[];
  readonly rows?: number;
}) {
  const token = extractMentionToken(props.value);
  const suggestions = token === null
    ? []
    : props.members
      .filter((m) => m.is_active && (`${m.nickname} ${m.display_name} ${m.email}`.toLowerCase().includes(token)))
      .slice(0, 6);

  /**
   * Complete active `@token` with selected member nickname.
   * @param nickname Member nickname to insert.
   */
  const pickMember = (nickname: string) => {
    const replaced = props.value.replace(/(^|\s)@([^\s@]{0,16})$/, `$1@${nickname} `);
    props.onChange(replaced);
  };

  return (
    <div className="stack" style={{ gap: 6 }}>
      <textarea
        className="textarea"
        style={{ minHeight: props.rows ? props.rows * 26 : 62 }}
        placeholder={props.placeholder}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
      {suggestions.length > 0 ? (
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          <span className="small muted">選擇 @提及成員：</span>
          {suggestions.map((m) => (
            <button key={m.email} type="button" className="pill-tag warn" onClick={() => pickMember(m.nickname || m.display_name)}>
              @{m.nickname || m.display_name}（{m.display_name}）
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
