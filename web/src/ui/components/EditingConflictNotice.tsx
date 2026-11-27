/**
 * @file Inline warning banner shown inside Tasks, Phases, or Discussions when another member is active on the same item.
 */
import { findPeersEditingTarget, type PresenceMember } from "../../domain/presence.ts";
import { Icon } from "./Icons.tsx";

/**
 * Render an inline collision warning if another online teammate is editing or viewing the same target.
 * @param props Active online peers, current item ID, and signed-in user email.
 * @returns Warning subcard JSX or null when no peer conflict exists.
 */
export function EditingConflictNotice(props: {
  readonly peers: readonly PresenceMember[];
  readonly targetId: string | null | undefined;
  readonly selfEmail: string;
}) {
  const conflicts = findPeersEditingTarget(props.peers, props.targetId, props.selfEmail);
  if (!conflicts.length) return null;
  const names = conflicts.map((c) => `${c.display_name} (${c.nickname})`).join("、");

  return (
    <div
      className="subcard row"
      role="status"
      style={{ borderLeft: "4px solid var(--warn)", gap: 8, fontSize: 12.5 }}
    >
      <Icon name="alert" />
      <span>
        <strong>協作防衝突提醒：</strong>
        {names} 目前也在檢視／修改此項目，系統已啟用樂觀鎖避免互相覆蓋。
      </span>
    </div>
  );
}
