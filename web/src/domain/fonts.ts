/**
 * @file Curated Google Fonts catalog for user-selectable Chinese and English typography pairings.
 */
import type { VisualStyle } from "./types.ts";

export interface FontOption {
  readonly id: string;
  readonly label: string;
  readonly family: string;
  readonly vibe: string;
}

export const GOOGLE_ZH_FONTS: readonly FontOption[] = Object.freeze([
  { id: "auto", label: "依視覺風格自動搭配", family: "", vibe: "隨目前風格切換" },
  { id: "noto-sans-tc", label: "思源黑體（Noto Sans TC）", family: '"Noto Sans TC"', vibe: "清晰現代黑體" },
  { id: "noto-serif-tc", label: "思源宋體（Noto Serif TC）", family: '"Noto Serif TC"', vibe: "正式學術襯線" },
  { id: "iansui", label: "芫荽體（Iansui）", family: '"Iansui"', vibe: "手寫筆記溫度" },
  { id: "lxgw-wenkai", label: "霞鶩文楷（LXGW WenKai TC）", family: '"LXGW WenKai TC"', vibe: "優雅鋼筆楷書" },
  { id: "huninn", label: "粉圓體（Huninn）", family: '"Huninn"', vibe: "圓潤可愛親和" },
  { id: "dotgothic16", label: "點陣像素（DotGothic16）", family: '"DotGothic16"', vibe: "復古遊戲像素" },
]);

export const GOOGLE_EN_FONTS: readonly FontOption[] = Object.freeze([
  { id: "auto", label: "依視覺風格自動搭配", family: "", vibe: "隨目前風格切換" },
  { id: "plus-jakarta", label: "Plus Jakarta Sans", family: '"Plus Jakarta Sans"', vibe: "俐落幾何無襯線" },
  { id: "playfair", label: "Playfair Display", family: '"Playfair Display"', vibe: "正式雜誌襯線" },
  { id: "fredoka", label: "Fredoka", family: '"Fredoka"', vibe: "圓滾可愛標題" },
  { id: "space-grotesk", label: "Space Grotesk", family: '"Space Grotesk"', vibe: "前衛實驗室感" },
  { id: "silkscreen", label: "Silkscreen", family: '"Silkscreen"', vibe: "8-bit 像素英數" },
  { id: "jetbrains-mono", label: "JetBrains Mono", family: '"JetBrains Mono"', vibe: "工程等寬字體" },
]);

const STYLE_DEFAULTS: Record<VisualStyle, { readonly en: string; readonly zh: string }> = {
  flow: { en: '"Fredoka"', zh: '"Iansui", "Noto Sans TC"' },
  editorial: { en: '"Playfair Display"', zh: '"Noto Serif TC"' },
  practice: { en: '"Silkscreen"', zh: '"DotGothic16", "Huninn"' },
  lab: { en: '"JetBrains Mono"', zh: '"Noto Sans TC"' },
};

/**
 * Resolve the effective CSS `font-family` stack from style preset and optional user Google Font picks.
 * @param style Active VisualStyle preset (`flow` | `editorial` | `practice`).
 * @param zhFontId Optional user-selected Chinese Google Font ID.
 * @param enFontId Optional user-selected English Google Font ID.
 * @returns CSS font-family stack string.
 */
export function resolveFontStack(style: VisualStyle, zhFontId?: string, enFontId?: string): string {
  const preset = STYLE_DEFAULTS[style] ?? STYLE_DEFAULTS.flow;
  const enOpt = enFontId && enFontId !== "auto" ? GOOGLE_EN_FONTS.find((f) => f.id === enFontId) : undefined;
  const zhOpt = zhFontId && zhFontId !== "auto" ? GOOGLE_ZH_FONTS.find((f) => f.id === zhFontId) : undefined;
  const enPart = enOpt?.family || preset.en;
  const zhPart = zhOpt?.family || preset.zh;
  return `${enPart}, ${zhPart}, "PingFang TC", system-ui, sans-serif`;
}
