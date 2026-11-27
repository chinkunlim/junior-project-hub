/**
 * @file Pure domain catalog and resolver for Thiings.co 3D monster avatars assigned to team members.
 */

export interface MonsterAvatar {
  readonly id: string;
  readonly name: string;
  readonly tagline: string;
  readonly filename: string;
}

export const MONSTER_AVATARS: readonly MonsterAvatar[] = Object.freeze([
  { id: "plush-monster", name: "絨毛小怪獸", tagline: "軟萌卻很有行動力的隊長擔當", filename: "plush-monster.webp" },
  { id: "ice-dragon", name: "冰晶小龍", tagline: "冷靜拆解論文與進度的守護者", filename: "ice-dragon.webp" },
  { id: "alien", name: "外星小怪", tagline: "腦洞大開的創意與點子發射器", filename: "alien.webp" },
  { id: "ghost", name: "小幽靈", tagline: "靜悄悄把細節修到完美", filename: "ghost.webp" },
  { id: "yeti", name: "雪山雪怪", tagline: "溫柔又可靠的研究夥伴", filename: "yeti.webp" },
  { id: "dragon", name: "噴火小龍", tagline: "衝刺死線時火力全開", filename: "dragon.webp" },
  { id: "swamp-monster", name: "沼澤小怪", tagline: "深潛文獻海裡撈寶的學者", filename: "swamp-monster.webp" },
  { id: "goblin", name: "精靈哥布林", tagline: "專治各種雜項與表單的小精靈", filename: "goblin.webp" },
  { id: "ogre", name: "大耳怪", tagline: "最會傾聽大家想法的好隊友", filename: "ogre.webp" },
  { id: "bogeyman", name: "暗影怪", tagline: "熬夜趕報告時的深夜戰友", filename: "bogeyman.webp" },
]);

const DEFAULT_MEMBER_AVATARS: Record<string, string> = Object.freeze({
  "demo.alt1@example.edu": "plush-monster",
  "demo.alt2@example.edu": "ice-dragon",
  "demo.alt3@example.edu": "alien",
  "demo.alt4@example.edu": "ghost",
  "demo.alt5@example.edu": "yeti",
  "demo.alt6@example.edu": "dragon",
  "advisor.alt@example.edu": "swamp-monster",
});

/**
 * Compute deterministic fallback avatar index for any email not explicitly mapped.
 * @param email Member email address.
 * @returns MonsterAvatar from catalog.
 */
function fallbackAvatarForEmail(email: string): MonsterAvatar {
  const normalized = email.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return MONSTER_AVATARS[hash % MONSTER_AVATARS.length];
}

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

/**
 * Check whether a custom avatar ID is a safe base64-encoded raster image data URL.
 * @param value Candidate avatar ID or data URL string.
 * @returns True if value is a safe raster image data URL.
 */
export function isCustomAvatarDataUrl(value?: string | null): value is string {
  return Boolean(value && SAFE_IMAGE_DATA_URL_RE.test(value.trim()));
}

/**
 * Resolve the effective monster avatar metadata and asset URL for a team member.
 * @param email Member email address.
 * @param customAvatarId Optional user-selected monster avatar ID or uploaded image data URL.
 * @param baseUrl Optional Vite base URL prefix (defaults to "./").
 * @returns MonsterAvatar with resolved `url`.
 */
export function resolveMemberAvatar(
  email: string,
  customAvatarId?: string | null,
  baseUrl = "./",
): MonsterAvatar & { readonly url: string } {
  const cleanId = (customAvatarId || "").trim();
  if (isCustomAvatarDataUrl(cleanId)) {
    return { id: cleanId, name: "自訂頭像", tagline: "使用者上傳的專屬頭像", filename: "", url: cleanId };
  }
  const byCustom = cleanId ? MONSTER_AVATARS.find((item) => item.id === cleanId) : undefined;
  const defaultId = DEFAULT_MEMBER_AVATARS[email.trim().toLowerCase()];
  const byDefault = defaultId ? MONSTER_AVATARS.find((item) => item.id === defaultId) : undefined;
  const chosen = byCustom || byDefault || fallbackAvatarForEmail(email);
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return {
    ...chosen,
    url: `${normalizedBase}avatars/monsters/${chosen.filename}`,
  };
}
