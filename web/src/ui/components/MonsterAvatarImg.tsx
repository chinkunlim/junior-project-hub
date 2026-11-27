/**
 * @file Reusable Thiings.co 3D monster avatar image badge for team members.
 */
import { resolveMemberAvatar } from "../../domain/avatars.ts";

/**
 * Render a circular 3D monster avatar image for a team member.
 * @param props Member email, optional custom avatar ID, pixel size, and optional CSS class.
 * @returns MonsterAvatarImg JSX.
 */
export function MonsterAvatarImg(props: {
  readonly email: string;
  readonly avatarId?: string | null;
  readonly size?: number;
  readonly className?: string;
}) {
  const size = props.size ?? 32;
  const baseUrl = import.meta.env.BASE_URL || "./";
  const avatar = resolveMemberAvatar(props.email, props.avatarId, baseUrl);
  return (
    <img
      src={avatar.url}
      alt={avatar.name}
      title={`${avatar.name}（${avatar.tagline}）`}
      width={size}
      height={size}
      className={props.className ? `monster-avatar ${props.className}` : "monster-avatar"}
      style={{ width: size, height: size }}
      loading="lazy"
    />
  );
}
