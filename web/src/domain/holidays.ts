/**
 * @file Seasonal & academic holiday calendar (2026-11-27 to 2027-06-05) and greeting metadata.
 */
import type { HolidayEffectId } from "./types.ts";

export type ActiveHolidayId = Exclude<HolidayEffectId, "auto" | "off">;

export interface HolidayMeta {
  readonly id: ActiveHolidayId;
  readonly label: string;
  readonly badge: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly greetingPrefix: string;
  readonly quote: string;
}

export const HOLIDAY_CALENDAR: readonly HolidayMeta[] = [
  {
    id: "christmas",
    label: "聖誕節",
    badge: "MERRY CHRISTMAS",
    startDate: "2026-12-21",
    endDate: "2026-12-27",
    greetingPrefix: "Ho Ho Ho! Merry Christmas,",
    quote: "下雪了！小怪獸戴上聖誕帽陪你寫研究計劃，記得喝杯熱可可暖暖手。",
  },
  {
    id: "finals",
    label: "期末考週",
    badge: "FINALS FOCUS",
    startDate: "2026-12-28",
    endDate: "2026-12-30",
    greetingPrefix: "期末考週應援中，",
    quote: "12 月最後一週全力衝刺！喝口水喘口氣，別被焦慮小怪獸綁架了。",
  },
  {
    id: "new_year",
    label: "跨年元旦",
    badge: "HAPPY NEW YEAR 2027",
    startDate: "2026-12-31",
    endDate: "2027-01-02",
    greetingPrefix: "Happy New Year 2027,",
    quote: "新的一年展開！願 2027 年收案順利、IRB 一次過關、論文靈感源源不絕。",
  },
  {
    id: "lunar_new_year",
    label: "農曆新年",
    badge: "LUNAR NEW YEAR",
    startDate: "2027-02-05",
    endDate: "2027-02-14",
    greetingPrefix: "新年快樂，恭喜發財，",
    quote: "丁未羊年大吉！祝整個專題團隊蛇去羊來、資料分析一帆風順。",
  },
  {
    id: "lantern",
    label: "元宵節",
    badge: "LANTERN FESTIVAL",
    startDate: "2027-02-20",
    endDate: "2027-02-21",
    greetingPrefix: "元宵節快樂，",
    quote: "點亮一盞暖燈，吃完湯圓再繼續打磨我們的小怪獸原型吧。",
  },
  {
    id: "spring_break",
    label: "春假連假",
    badge: "SPRING BREAK",
    startDate: "2027-04-02",
    endDate: "2027-04-05",
    greetingPrefix: "春假愉快，",
    quote: "清明春假記得好好休息，讓腦中的小怪獸也出門曬曬太陽。",
  },
  {
    id: "finale",
    label: "結案衝刺",
    badge: "CAPSTONE FINALE",
    startDate: "2027-05-24",
    endDate: "2027-06-05",
    greetingPrefix: "最後一哩路加油，",
    quote: "下學期期末與專題成果發表倒數！我們一起把作品完美送上台。",
  },
];

export const HOLIDAY_OPTIONS: readonly { readonly id: HolidayEffectId; readonly label: string }[] = [
  { id: "auto", label: "自動依日期" },
  { id: "off", label: "關閉特效" },
  ...HOLIDAY_CALENDAR.map((h) => ({ id: h.id, label: h.label })),
];

/**
 * Resolve active holiday effect from user preference and current ISO date (`YYYY-MM-DD`).
 * @param pref User holiday preference (`auto`, `off`, or specific holiday ID).
 * @param isoDate Today's ISO date string (`YYYY-MM-DD`).
 * @returns Matching `HolidayMeta` or null when no effect should display.
 */
export function resolveActiveHoliday(pref: HolidayEffectId | undefined, isoDate: string): HolidayMeta | null {
  if (pref === "off") return null;
  if (pref && pref !== "auto") {
    return HOLIDAY_CALENDAR.find((h) => h.id === pref) ?? null;
  }
  return HOLIDAY_CALENDAR.find((h) => isoDate >= h.startDate && isoDate <= h.endDate) ?? null;
}
