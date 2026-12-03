/**
 * @file Zero-emoji Lucide-style stroke SVG icon component used across the entire workspace.
 */

export type IconName =
  | "overview"
  | "tasks"
  | "schedule"
  | "meetings"
  | "resources"
  | "audit"
  | "admin"
  | "customize"
  | "sidebar"
  | "plus"
  | "download"
  | "upload"
  | "external"
  | "chevronRight"
  | "check"
  | "alert"
  | "pin"
  | "trash"
  | "logout"
  | "sparkles"
  | "refresh"
  | "bell"
  | "search"
  | "link"
  | "chat"
  | "close"
  | "chevronLeft"
  | "menu";

const ICON_PATHS: Record<IconName, readonly string[]> = {
  overview: [
    "M3 3h7v9H3z",
    "M14 3h7v5h-7z",
    "M14 12h7v9h-7z",
    "M3 16h7v5H3z",
  ],
  tasks: [
    "M9 11l3 3L22 4",
    "M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
  ],
  schedule: [
    "M3 4h18v18H3z",
    "M16 2v4",
    "M8 2v4",
    "M3 10h18",
  ],
  meetings: [
    "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z",
    "M14 2v6h6",
    "M8 13h8",
    "M8 17h5",
  ],
  resources: [
    "M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z",
  ],
  chat: [
    "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  ],
  close: [
    "M18 6L6 18",
    "M6 6l12 12",
  ],
  menu: [
    "M4 6h16",
    "M4 12h16",
    "M4 18h16",
  ],
  audit: [
    "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
    "M9 12l2 2 4-4",
  ],
  admin: [
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z",
  ],
  customize: [
    "M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13a1.65 1.65 0 0 1 1.23-2.79h2c3.05 0 5.56-2.5 5.56-5.55C22 6.01 17.46 2 12 2z",
    "M7.5 10.5h.01",
    "M10.5 7.5h.01",
    "M14.5 7.5h.01",
    "M16.5 11.5h.01",
  ],
  sidebar: ["M3 3h18v18H3z", "M9 3v18"],
  plus: ["M12 5v14", "M5 12h14"],
  download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"],
  upload: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M17 8l-5-5-5 5", "M12 3v12"],
  external: ["M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6", "M15 3h6v6", "M10 14L21 3"],
  chevronRight: ["M9 18l6-6-6-6"],
  check: ["M20 6L9 17l-5-5"],
  alert: ["M12 9v4", "M12 17h.01", "M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"],
  pin: ["M12 17v5", "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"],
  trash: ["M3 6h18", "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6", "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"],
  logout: ["M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "M16 17l5-5-5-5", "M21 12H9"],
  sparkles: ["M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z", "M5 18l.9 2.1L8 21l-2.1.9L5 24l-.9-2.1L2 21l2.1-.9z"],
  refresh: ["M23 4v6h-6", "M1 20v-6h6", "M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"],
  bell: ["M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9", "M13.73 21a2 2 0 0 1-3.46 0"],
  search: ["M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z", "M21 21l-4.35-4.35"],
  link: ["M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71", "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"],
  chevronLeft: ["M15 18l-6-6 6-6"],
};

/**
 * Render a clean stroke-only SVG icon matching Lucide geometry.
 * @param props Icon name and optional size modifier.
 * @returns SVG element.
 */
export function Icon(props: { readonly name: IconName; readonly large?: boolean }) {
  const paths = ICON_PATHS[props.name] ?? ICON_PATHS.overview;
  return (
    <svg className={props.large ? "ico ico-lg" : "ico"} viewBox="0 0 24 24" aria-hidden="true">
      {paths.map((d, idx) => (
        <path key={idx} d={d} />
      ))}
    </svg>
  );
}

/**
 * Render monochrome geometric Brainie monster brand mark for 《腦中的小怪獸製造所》.
 * @param props Optional pixel size (defaults to 28).
 * @returns Brand SVG element.
 */
export function MonsterMark(props: { readonly size?: number }) {
  const s = props.size ?? 28;
  return (
    <svg className="monster-mark" width={s} height={s} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 11L6 4l6 4a9 9 0 0 1 8 0l6-4-2 7a10 10 0 0 1 1 5c0 5.5-4.5 10-9 10s-9-4.5-9-10a10 10 0 0 1 1-5z" />
      <circle cx="12.5" cy="15.5" r="1.2" fill="currentColor" />
      <circle cx="19.5" cy="15.5" r="1.2" fill="currentColor" />
      <path d="M12.5 20c2.2 1.4 4.8 1.4 7 0" />
    </svg>
  );
}

/**
 * Render minimal geometric monster micro-expression SVG matching task/phase status.
 * @param props Status mood (`idle` | `working` | `blocked` | `done`) and optional size.
 * @returns Micro-expression SVG JSX.
 */
export function MonsterMoodMark(props: {
  readonly mood: "idle" | "working" | "blocked" | "done";
  readonly size?: number;
}) {
  const s = props.size ?? 16;
  const mouth = props.mood === "done"
    ? "M5.5 10.5c1.3 1.4 3.7 1.4 5 0"
    : props.mood === "blocked"
      ? "M5.5 11.5c1.2-1 3.8-1 5 0"
      : "M6 10.5h4";
  return (
    <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <rect x="2.5" y="3" width="11" height="10" rx="4" />
      <path d="M5.5 3L4.5 1.5M10.5 3L11.5 1.5" />
      <circle cx="6" cy="7.2" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="10" cy="7.2" r="0.8" fill="currentColor" stroke="none" />
      <path d={mouth} />
    </svg>
  );
}
