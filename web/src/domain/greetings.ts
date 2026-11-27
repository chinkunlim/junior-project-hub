/**
 * @file Personalized time-of-day greetings and deterministic daily motivation quotes.
 */
import type { DailyQuotesConfig, GreetingTemplates } from "./types.ts";

export type TimePeriod = "morning" | "afternoon" | "evening";

/**
 * Determine time-of-day greeting bucket from 24-hour clock hour.
 * @param hour Hour of day (0-23).
 * @returns Greeting period key.
 */
export function resolveTimePeriod(hour: number): TimePeriod {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

/**
 * Render warm personalized greeting using the member's nickname and active template.
 * @param templates Morning, afternoon, and evening greeting templates.
 * @param nickname Member short nickname (e.g. 小明).
 * @param hour Current hour (0-23).
 * @returns Formatted greeting string with nickname substituted.
 */
export function formatGreeting(templates: GreetingTemplates, nickname: string, hour: number): string {
  const period = resolveTimePeriod(hour);
  const raw = templates[period] || "你好，{{nickname}}。";
  return raw.replaceAll("{{nickname}}", nickname || "夥伴");
}

/**
 * Compute deterministic FNV-1a integer hash for YYYY-MM-DD strings.
 * @param dateKey Date string in YYYY-MM-DD format.
 * @returns Non-negative integer hash.
 */
function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Pick the daily micro-humor motivation quote, preferring date-special easter eggs.
 * @param config Daily quotes configuration from project_settings.
 * @param dateKey Target calendar date (YYYY-MM-DD).
 * @returns Quote text and whether it came from a date-special milestone.
 */
export function pickDailyQuote(
  config: DailyQuotesConfig,
  dateKey: string,
): { readonly text: string; readonly isSpecial: boolean } {
  if (!config.enabled) {
    return { text: "", isSpecial: false };
  }
  const special = config.date_specials[dateKey];
  if (special) {
    return { text: special, isSpecial: true };
  }
  if (!config.pool.length) {
    return { text: "今天也一步一步把小怪獸研究推進吧。", isSpecial: false };
  }
  const index = hashDateKey(dateKey) % config.pool.length;
  return { text: config.pool[index], isSpecial: false };
}
