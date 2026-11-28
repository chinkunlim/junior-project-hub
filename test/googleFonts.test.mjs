/**
 * @file TDD tests for on-demand Google Fonts loading: only the families the active theme uses are requested.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { buildGoogleFontsHref, requiredFontFamilies } from "../web/src/domain/fonts.ts";

test("requiredFontFamilies returns only the active style's fonts plus the mono font", () => {
  assert.deepEqual(requiredFontFamilies("flow"), ["Fredoka", "Iansui", "Noto Sans TC", "JetBrains Mono"]);
  assert.deepEqual(requiredFontFamilies("editorial"), ["Playfair Display", "Noto Serif TC", "JetBrains Mono"]);
});

test("requiredFontFamilies honours user font picks over the style preset", () => {
  assert.deepEqual(requiredFontFamilies("flow", "lxgw-wenkai", "space-grotesk"), ["Space Grotesk", "LXGW WenKai TC", "JetBrains Mono"]);
  assert.deepEqual(requiredFontFamilies("lab", "auto", "auto"), ["JetBrains Mono", "Noto Sans TC"]);
});

test("buildGoogleFontsHref builds a css2 URL with weights and display=swap for known families only", () => {
  const href = buildGoogleFontsHref(["Noto Sans TC", "JetBrains Mono", "Unknown Font"]);
  assert.equal(
    href,
    "https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;800&family=JetBrains+Mono:wght@400;600&display=swap",
  );
  assert.equal(buildGoogleFontsHref([]), "");
});
