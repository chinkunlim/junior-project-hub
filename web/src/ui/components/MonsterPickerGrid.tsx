/**
 * @file Reusable monster avatar gallery picker shared between CustomizeView and TeamChatDrawer.
 */
import { MONSTER_AVATARS, resolveMemberAvatar } from "../../domain/avatars.ts";

/**
 * Render a selectable grid of Thiings.co 3D monster avatars for the signed-in user.
 * @param props User email, current custom avatar ID, selection callback, and optional compact flag.
 * @returns MonsterPickerGrid JSX.
 */
export function MonsterPickerGrid(props: {
  readonly email: string;
  readonly currentAvatarId?: string | null;
  readonly onSelect: (avatarId: string) => void;
  readonly compact?: boolean;
}) {
  const baseUrl = import.meta.env.BASE_URL || "./";
  const active = resolveMemberAvatar(props.email, props.currentAvatarId, baseUrl);

  return (
    <div className={`monster-grid${props.compact ? " compact" : ""}`} role="radiogroup" aria-label="選擇我的小怪獸頭像">
      {MONSTER_AVATARS.map((monster) => {
        const isSelected = monster.id === active.id;
        const imgUrl = resolveMemberAvatar(props.email, monster.id, baseUrl).url;
        return (
          <button
            key={monster.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            className={`monster-choice${isSelected ? " on" : ""}`}
            onClick={() => props.onSelect(monster.id)}
            title={monster.tagline}
          >
            <img src={imgUrl} alt={monster.name} width={props.compact ? 40 : 52} height={props.compact ? 40 : 52} loading="lazy" />
            <span className="monster-choice-name">{monster.name}</span>
          </button>
        );
      })}
    </div>
  );
}
