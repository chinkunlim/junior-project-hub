/**
 * @file Pure helpers for 4-color custom theme palettes (hex normalization, contrast ink, and CSS variable generation).
 */

export const CUSTOM_PALETTE_CSS_KEYS = [
  "--canvas", "--surface", "--surface-2", "--line",
  "--ink", "--muted", "--faint",
  "--primary", "--primary-ink", "--accent", "--accent-soft", "--accent-glow",
  "--dock-bg", "--track",
] as const;

/**
 * Normalize a hex color string to uppercase `#RRGGBB`, or return null if invalid.
 * @param raw Raw user input (e.g. `c9996b` or `#C9996B`).
 * @returns Normalized `#RRGGBB` string or null.
 */
export function normalizeHexColor(raw: string): string | null {
  const clean = raw.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return `#${clean.toUpperCase()}`;
}

/**
 * Parse `#RRGGBB` into RGB channel numbers [0..255].
 * @param hex Normalized `#RRGGBB` string.
 * @returns Tuple of [r, g, b].
 */
function hexToRgb(hex: string): readonly [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Compute WCAG relative luminance [0..1] for a `#RRGGBB` color.
 * @param hex Normalized `#RRGGBB` string.
 * @returns Relative luminance between 0 (black) and 1 (white).
 */
export function getHexLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Choose readable foreground ink (`#FFFFFF` or `#161616`) for a given background hex.
 * @param bgHex Background `#RRGGBB` color.
 * @returns Contrasting `#FFFFFF` or `#161616` hex string.
 */
export function pickContrastInk(bgHex: string): string {
  return getHexLuminance(bgHex) > 0.42 ? "#161616" : "#FFFFFF";
}

/**
 * Build CSS custom properties map from a 4-color palette `[canvas, accent, ink/dock, primary]`.
 * @param colors 4-color tuple `[bgHex, accentHex, darkHex, primaryHex]`.
 * @param mode Effective theme mode (`light` or `dark`).
 * @returns Record of CSS variable names to values.
 */
export function buildCustomPaletteVars(
  colors: readonly [string, string, string, string],
  mode: "light" | "dark",
): Record<string, string> {
  const [c1, c2, c3, c4] = colors.map((c) => normalizeHexColor(c) ?? "#888888") as [string, string, string, string];
  const [ar, ag, ab] = hexToRgb(c2);
  const [pr, pg, pb] = hexToRgb(c4);
  if (mode === "dark") {
    return {
      "--canvas": "#111312",
      "--surface": "#191c1b",
      "--surface-2": "#212523",
      "--line": "rgba(255, 255, 255, 0.1)",
      "--ink": c1,
      "--muted": `color-mix(in srgb, ${c1} 72%, #888888)`,
      "--faint": `color-mix(in srgb, ${c1} 52%, #888888)`,
      "--primary": c4,
      "--primary-ink": pickContrastInk(c4),
      "--accent": c2,
      "--accent-soft": `rgba(${ar}, ${ag}, ${ab}, 0.2)`,
      "--accent-glow": `rgba(${ar}, ${ag}, ${ab}, 0.32)`,
      "--dock-bg": c3,
      "--track": `rgba(${pr}, ${pg}, ${pb}, 0.22)`,
    };
  }
  return {
    "--canvas": c1,
    "--surface": "#FFFFFF",
    "--surface-2": `color-mix(in srgb, ${c1} 55%, #FFFFFF)`,
    "--line": "rgba(35, 30, 25, 0.1)",
    "--ink": c3,
    "--muted": `color-mix(in srgb, ${c3} 72%, ${c1})`,
    "--faint": `color-mix(in srgb, ${c3} 55%, ${c1})`,
    "--primary": c4,
    "--primary-ink": pickContrastInk(c4),
    "--accent": c2,
    "--accent-soft": `rgba(${ar}, ${ag}, ${ab}, 0.18)`,
    "--accent-glow": `rgba(${ar}, ${ag}, ${ab}, 0.3)`,
    "--dock-bg": c3,
    "--track": `color-mix(in srgb, ${c1} 82%, ${c3})`,
  };
}
