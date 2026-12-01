/**
 * @file Schedule event-type presets: built-in types, team-shared custom types persisted in localStorage, and label resolution.
 */
import { createLogger } from "../../../config/logger.ts";
import type { EventType, ScheduleEvent } from "../../../domain/types.ts";

const logger = createLogger("ui/schedule/eventTypes");

const SHARED_EVENT_TYPES_KEY = "jph_shared_event_types_v1";

export interface EventTypePreset {
  readonly label: string;
  readonly eventType: EventType;
}

const BUILTIN_EVENT_TYPES: readonly EventTypePreset[] = [
  { label: "指導老師 Meeting", eventType: "advisor_meeting" },
  { label: "團隊討論", eventType: "advisor_meeting" },
  { label: "施測行程", eventType: "advisor_meeting" },
  { label: "里程碑", eventType: "milestone" },
];

/**
 * Resolve display label for a ScheduleEvent, preferring shared custom label when present.
 * @param evt ScheduleEvent record.
 * @returns Human-readable type label without slash separators.
 */
export function resolveEventTypeLabel(evt: ScheduleEvent): string {
  if (evt.event_type_label) return evt.event_type_label;
  if (evt.event_type === "advisor_meeting") return "指導老師 Meeting";
  if (evt.event_type === "milestone") return "里程碑";
  return "團隊討論";
}

/**
 * Collect deduplicated shared custom event type labels from localStorage and existing events.
 * @param events Existing ScheduleEvent list.
 * @returns Merged list of EventTypePreset options.
 */
export function buildSharedEventTypes(events: readonly ScheduleEvent[]): EventTypePreset[] {
  const seen = new Map<string, EventTypePreset>();
  for (const item of BUILTIN_EVENT_TYPES) seen.set(item.label.toLowerCase(), item);
  if (typeof window !== "undefined") {
    try {
      const raw = JSON.parse(window.localStorage.getItem(SHARED_EVENT_TYPES_KEY) || "[]");
      if (Array.isArray(raw)) {
        for (const label of raw) {
          const clean = String(label || "").trim();
          if (clean && !seen.has(clean.toLowerCase())) seen.set(clean.toLowerCase(), { label: clean, eventType: "advisor_meeting" });
        }
      }
    } catch (err) {
      logger.warn("ignoring malformed shared event types in localStorage", { err: String(err) });
    }
  }
  for (const evt of events) {
    const clean = (evt.event_type_label || "").trim();
    if (clean && !seen.has(clean.toLowerCase())) seen.set(clean.toLowerCase(), { label: clean, eventType: evt.event_type });
  }
  return Array.from(seen.values());
}

/**
 * Persist a newly created custom event type label into shared storage if not already present.
 * @param label Normalized event type label.
 */
export function persistSharedEventType(label: string): void {
  if (typeof window === "undefined") return;
  const clean = label.trim();
  if (!clean) return;
  try {
    const prev = JSON.parse(window.localStorage.getItem(SHARED_EVENT_TYPES_KEY) || "[]");
    const list: string[] = Array.isArray(prev) ? prev.map(String) : [];
    if (!list.some((x) => x.trim().toLowerCase() === clean.toLowerCase())) {
      window.localStorage.setItem(SHARED_EVENT_TYPES_KEY, JSON.stringify([...list, clean]));
    }
  } catch (err) {
    logger.warn("failed to persist shared event type", { err: String(err) });
  }
}
