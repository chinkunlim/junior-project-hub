/**
 * @file Automatic phase title renumbering when project phases are reordered.
 */
import { createLogger } from "../config/logger.ts";

const logger = createLogger("domain/phaseOrder");
const CHINESE_NUMERALS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"] as const;

/**
 * Convert a 1-based order number to Chinese numeral (1..10) or Arabic string above 10.
 * @param order 1-based phase order index.
 * @returns Chinese numeral or stringified number.
 */
function toChineseOrder(order: number): string {
  if (order >= 1 && order < CHINESE_NUMERALS.length) {
    return CHINESE_NUMERALS[order];
  }
  return String(order);
}

/**
 * Rewrite leading `階段X` or `N.` prefix in a phase title to match its new 1-based order.
 * @param title Current phase title.
 * @param newOrder New 1-based display order.
 * @returns Updated title when a recognized prefix exists, else original title.
 */
export function renumberPhaseTitle(title: string, newOrder: number): string {
  const trimmed = String(title ?? "").trim();
  if (!trimmed) return trimmed;

  const chineseStageMatch = trimmed.match(/^階段\s*[一二三四五六七八九十\d]+(.*)$/);
  if (chineseStageMatch) {
    const next = `階段${toChineseOrder(newOrder)}${chineseStageMatch[1]}`;
    if (next !== trimmed) logger.info("renumbered phase title", { from: trimmed, to: next });
    return next;
  }

  const numericPrefixMatch = trimmed.match(/^(\d+)\.(\s+.*)$/);
  if (numericPrefixMatch) {
    const next = `${newOrder}.${numericPrefixMatch[2]}`;
    if (next !== trimmed) logger.info("renumbered numeric phase title", { from: trimmed, to: next });
    return next;
  }

  return trimmed;
}
