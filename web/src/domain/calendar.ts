/**
 * @file Calendar, Gantt project span math, Google Calendar URL builder, and .ics exporter.
 */
import type { Phase, ScheduleEvent } from "./types.ts";

const MS_PER_DAY = 86_400_000;

export interface ProjectSpanMetrics {
  readonly totalDays: number;
  readonly totalWeeks: number;
  readonly elapsedDays: number;
  readonly currentWeek: number;
  readonly progressPct: number;
}

export interface PhaseBarGeometry {
  readonly leftPct: number;
  readonly widthPct: number;
  readonly completionPct: number;
  readonly doneCount: number;
  readonly totalCount: number;
}

/**
 * Parse YYYY-MM-DD into UTC midnight epoch milliseconds.
 * @param dateStr Date string (YYYY-MM-DD or ISO datetime).
 * @returns Epoch milliseconds at UTC midnight.
 */
export function toUtcDayMs(dateStr: string): number {
  const day = dateStr.slice(0, 10);
  const parsed = Date.parse(`${day}T00:00:00Z`);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

/**
 * Compute overall project duration, elapsed week, and progress percentage along the project span.
 * @param startDate Project start date (YYYY-MM-DD).
 * @param endDate Project end date (YYYY-MM-DD).
 * @param todayDate Reference current date (YYYY-MM-DD).
 * @returns Computed span metrics.
 */
export function computeProjectSpanMetrics(
  startDate: string,
  endDate: string,
  todayDate: string,
): ProjectSpanMetrics {
  const startMs = toUtcDayMs(startDate);
  const endMs = Math.max(startMs + MS_PER_DAY, toUtcDayMs(endDate));
  const todayMs = toUtcDayMs(todayDate);
  const totalDays = Math.max(1, Math.round((endMs - startMs) / MS_PER_DAY));
  const totalWeeks = Math.max(1, Math.ceil(totalDays / 7));
  const rawElapsed = Math.round((todayMs - startMs) / MS_PER_DAY);
  const elapsedDays = Math.min(totalDays, Math.max(0, rawElapsed));
  const currentWeek = Math.min(totalWeeks, Math.max(1, Math.floor(elapsedDays / 7) + 1));
  const progressPct = Math.round((elapsedDays / totalDays) * 100);
  return { totalDays, totalWeeks, elapsedDays, currentWeek, progressPct };
}

/**
 * Calculate horizontal Gantt bar placement and checklist completion percentage for one phase.
 * @param phase Phase record with checklist and start/end dates.
 * @param projectStart Project start date (YYYY-MM-DD).
 * @param projectEnd Project end date (YYYY-MM-DD).
 * @returns Position percentages and checklist counts.
 */
export function computePhaseBar(
  phase: Phase,
  projectStart: string,
  projectEnd: string,
): PhaseBarGeometry {
  const pStart = toUtcDayMs(projectStart);
  const pEnd = Math.max(pStart + MS_PER_DAY, toUtcDayMs(projectEnd));
  const span = pEnd - pStart;
  const s = Math.max(pStart, toUtcDayMs(phase.start_date));
  const e = Math.min(pEnd, Math.max(s + MS_PER_DAY, toUtcDayMs(phase.end_date)));
  const leftPct = Math.max(0, Math.min(96, ((s - pStart) / span) * 100));
  const widthPct = Math.max(4, Math.min(100 - leftPct, ((e - s) / span) * 100));
  const totalCount = phase.checklist.length;
  const doneCount = phase.checklist.filter((item) => item.completed).length;
  const completionPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  return {
    leftPct: Number(leftPct.toFixed(1)),
    widthPct: Number(widthPct.toFixed(1)),
    completionPct,
    doneCount,
    totalCount,
  };
}

/**
 * Format an ISO datetime string to compact UTC timestamp required by Google Calendar and ICS.
 * @param iso Date/time string.
 * @returns Basic UTC format YYYYMMDDTHHMMSSZ.
 */
function toBasicUtcStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "20261127T090000Z";
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

/**
 * Build a prefilled Google Calendar event creation URL for an event or advisor meeting.
 * @param event Schedule event record.
 * @returns Ready-to-open Google Calendar render URL.
 */
export function buildGoogleCalendarUrl(event: ScheduleEvent): string {
  const start = toBasicUtcStamp(event.start_at);
  const end = toBasicUtcStamp(event.end_at || event.start_at);
  const checklistText = event.checklist.length
    ? `\n\n會前清單:\n${event.checklist.map((c) => `- [${c.done ? "x" : " "}] ${c.title}`).join("\n")}`
    : "";
  const details = `${event.agenda || ""}${checklistText}`.trim();
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${start}/${end}`,
    details,
    location: event.location_or_meet || "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Escape reserved characters in ICS text fields.
 * @param value Raw text string.
 * @returns Escaped ICS string.
 */
function escapeIcsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

/**
 * Generate RFC-5545 .ics calendar file contents for one or more schedule events.
 * @param events Schedule events to export.
 * @param calendarName Display calendar title.
 * @returns Complete iCalendar file string.
 */
export function generateIcsContent(events: readonly ScheduleEvent[], calendarName: string): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Junior Project Hub//ZH-TW",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];
  for (const evt of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${evt.id}@junior-project-hub`,
      `DTSTART:${toBasicUtcStamp(evt.start_at)}`,
      `DTEND:${toBasicUtcStamp(evt.end_at || evt.start_at)}`,
      `SUMMARY:${escapeIcsText(evt.title)}`,
      `DESCRIPTION:${escapeIcsText(evt.agenda || evt.feedback || "")}`,
      `LOCATION:${escapeIcsText(evt.location_or_meet || "")}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

/**
 * Build 7 YYYY-MM-DD strings representing the Monday-Sunday week containing `anchorDate`.
 * @param anchorDate Date inside the desired week (YYYY-MM-DD).
 * @returns Array of 7 YYYY-MM-DD strings starting Monday.
 */
export function buildWeekDays(anchorDate: string): readonly string[] {
  const anchor = new Date(`${anchorDate.slice(0, 10)}T00:00:00Z`);
  const dayOfWeek = (anchor.getUTCDay() + 6) % 7;
  const mondayMs = anchor.getTime() - dayOfWeek * MS_PER_DAY;
  return Array.from({ length: 7 }, (_, i) => new Date(mondayMs + i * MS_PER_DAY).toISOString().slice(0, 10));
}

/**
 * Build a 35-cell (5 weeks, Monday-first) month grid for a given year and 1-based month.
 * @param year Four-digit year.
 * @param month 1-based month (1-12).
 * @returns Array of cell descriptors with YYYY-MM-DD and inMonth flag.
 */
export function buildMonthGrid(
  year: number,
  month: number,
): readonly { readonly date: string; readonly dayNum: number; readonly inMonth: boolean }[] {
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const offset = (firstDay.getUTCDay() + 6) % 7;
  const gridStartMs = firstDay.getTime() - offset * MS_PER_DAY;
  return Array.from({ length: 35 }, (_, idx) => {
    const d = new Date(gridStartMs + idx * MS_PER_DAY);
    return {
      date: d.toISOString().slice(0, 10),
      dayNum: d.getUTCDate(),
      inMonth: d.getUTCMonth() === month - 1,
    };
  });
}
