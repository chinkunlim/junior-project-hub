/**
 * @file Pure parser and validation contract for AI multi-entity bundle publishing (CLI and web import modal).
 */
import type { EventType, MeetingType, ResourceCategory, TaskPriority } from "./types.ts";
import { detectResourceCategory } from "./driveUrl.ts";

export interface BundleAnnouncementInput {
  readonly title: string;
  readonly body: string;
  readonly category?: string;
  readonly is_pinned?: boolean;
}

export interface BundleMeetingInput {
  readonly meeting_type?: MeetingType;
  readonly title: string;
  readonly meeting_date?: string;
  readonly attendees?: readonly string[];
  readonly summary: string;
  readonly advisor_feedback?: string;
  readonly action_items?: readonly { readonly title: string; readonly assignee_email?: string; readonly due_date?: string | null }[];
}

export interface BundleTaskInput {
  readonly title: string;
  readonly description?: string;
  readonly priority?: TaskPriority;
  readonly assignees?: readonly string[];
  readonly due_date?: string | null;
  readonly phase_id?: string | null;
  readonly tags?: readonly string[];
}

export interface BundlePhaseUpdateInput {
  readonly phase_id: string;
  readonly start_date?: string;
  readonly end_date?: string;
  readonly blocked?: boolean;
  readonly blocked_reason?: string;
  readonly started_early?: boolean;
}

export interface BundleDiscussionInput {
  readonly title: string;
  readonly items?: readonly string[];
  readonly phase_id?: string | null;
}

export interface BundleResourceInput {
  readonly title: string;
  readonly url: string;
  readonly category?: ResourceCategory;
  readonly description?: string;
}

export interface BundleEventInput {
  readonly event_type?: EventType;
  readonly title: string;
  readonly start_at: string;
  readonly end_at: string;
  readonly location_or_meet?: string;
  readonly agenda?: string;
}

export interface PublishBundlePayload {
  readonly bundle_title: string;
  readonly source: string;
  readonly announcements: readonly BundleAnnouncementInput[];
  readonly meeting_notes: readonly BundleMeetingInput[];
  readonly tasks: readonly BundleTaskInput[];
  readonly phase_updates: readonly BundlePhaseUpdateInput[];
  readonly discussions: readonly BundleDiscussionInput[];
  readonly resources: readonly BundleResourceInput[];
  readonly schedule_events: readonly BundleEventInput[];
}

export interface PublishBundleResult {
  readonly bundle_title: string;
  readonly announcements: number;
  readonly meeting_notes: number;
  readonly tasks: number;
  readonly phase_updates: number;
  readonly discussions: number;
  readonly resources: number;
  readonly schedule_events: number;
}

/**
 * Validate non-empty URL string using standard URL parser.
 * @param raw Raw URL text.
 * @param label Field label for clear validation message.
 * @returns Trimmed valid URL string.
 */
function assertValidUrl(raw: unknown, label: string): string {
  const txt = String(raw ?? "").trim();
  try {
    const parsed = new URL(txt);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("protocol");
    return txt;
  } catch {
    throw new Error(`${label} URL 格式不合法：${txt || "(空白)"}`);
  }
}

/**
 * Normalize array items from raw bundle object with explicit required-title validation.
 * @param list Unknown field value expected to be an array.
 * @param mapper Pure normalization callback per element.
 * @returns Normalized typed array.
 */
function mapBundleSection<T>(list: unknown, mapper: (item: Record<string, unknown>, idx: number) => T): T[] {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) throw new Error("批次發佈格式錯誤：區塊必須為 JSON 陣列。");
  return list.map((entry, idx) => mapper((entry ?? {}) as Record<string, unknown>, idx));
}

/**
 * Normalize announcements and meeting notes sections from parsed bundle JSON.
 * @param parsed Raw bundle object.
 * @returns Validated announcements and meeting notes arrays.
 */
function parseCommSections(parsed: Record<string, unknown>) {
  const announcements = mapBundleSection(parsed.announcements, (a, i) => {
    const title = String(a.title || "").trim();
    if (!title) throw new Error(`第 ${i + 1} 則公告缺少 title`);
    return { title, body: String(a.body || "").trim(), category: String(a.category || "一般通知"), is_pinned: Boolean(a.is_pinned) };
  });
  const meeting_notes = mapBundleSection(parsed.meeting_notes, (m, i) => {
    const title = String(m.title || "").trim();
    if (!title) throw new Error(`第 ${i + 1} 份會議紀錄缺少 title`);
    return {
      title, meeting_type: (m.meeting_type === "advisor" ? "advisor" : "team") as MeetingType,
      meeting_date: String(m.meeting_date || new Date().toISOString().slice(0, 10)).slice(0, 10),
      attendees: Array.isArray(m.attendees) ? m.attendees.map(String) : [],
      summary: String(m.summary || ""), advisor_feedback: String(m.advisor_feedback || ""),
      action_items: Array.isArray(m.action_items) ? m.action_items as BundleMeetingInput["action_items"] : [],
    };
  });
  return { announcements, meeting_notes };
}

/**
 * Normalize tasks, phase updates, discussions, resources, and schedule events sections.
 * @param parsed Raw bundle object.
 * @returns Validated execution & knowledge sections.
 */
function parseWorkSections(parsed: Record<string, unknown>) {
  const tasks = mapBundleSection(parsed.tasks, (t, i) => {
    const title = String(t.title || "").trim();
    if (!title) throw new Error(`第 ${i + 1} 項任務缺少 title`);
    const pri: TaskPriority = t.priority === "high" || t.priority === "low" ? t.priority : "medium";
    return { title, description: String(t.description || ""), priority: pri, assignees: Array.isArray(t.assignees) ? t.assignees.map(String) : [], due_date: t.due_date ? String(t.due_date).slice(0, 10) : null, phase_id: t.phase_id ? String(t.phase_id) : null, tags: Array.isArray(t.tags) ? t.tags.map(String) : ["AI彙整"] };
  });
  const phase_updates = mapBundleSection(parsed.phase_updates, (p, i) => {
    const phaseId = String(p.phase_id || "").trim();
    if (!phaseId) throw new Error(`第 ${i + 1} 筆階段更新缺少 phase_id`);
    return { phase_id: phaseId, start_date: p.start_date ? String(p.start_date).slice(0, 10) : undefined, end_date: p.end_date ? String(p.end_date).slice(0, 10) : undefined, blocked: typeof p.blocked === "boolean" ? p.blocked : undefined, blocked_reason: p.blocked_reason !== undefined ? String(p.blocked_reason) : undefined, started_early: typeof p.started_early === "boolean" ? p.started_early : undefined };
  });
  const discussions = mapBundleSection(parsed.discussions, (d, i) => {
    const title = String(d.title || "").trim();
    if (!title) throw new Error(`第 ${i + 1} 則討論缺少 title`);
    return { title, items: Array.isArray(d.items) ? d.items.map(String) : [], phase_id: d.phase_id ? String(d.phase_id) : null };
  });
  const resources = mapBundleSection(parsed.resources, (r, i) => {
    const title = String(r.title || "").trim();
    if (!title) throw new Error(`第 ${i + 1} 筆資源缺少 title`);
    const url = assertValidUrl(r.url, `第 ${i + 1} 筆資源`);
    return { title, url, category: (r.category as ResourceCategory) || detectResourceCategory(url), description: String(r.description || "") };
  });
  const schedule_events = mapBundleSection(parsed.schedule_events, (ev, i) => {
    const title = String(ev.title || "").trim();
    if (!title || !ev.start_at || !ev.end_at) throw new Error(`第 ${i + 1} 筆行程缺少必要欄位`);
    return { event_type: (ev.event_type as EventType) || "milestone", title, start_at: String(ev.start_at), end_at: String(ev.end_at), location_or_meet: String(ev.location_or_meet || ""), agenda: String(ev.agenda || "") };
  });
  return { tasks, phase_updates, discussions, resources, schedule_events };
}

/**
 * Parse and validate an AI-generated multi-entity bundle JSON string.
 * @param rawText JSON string payload describing announcements, meetings, tasks, phases, discussions, and resources.
 * @returns Normalized PublishBundlePayload ready for preview and repository persistence.
 */
export function parsePublishBundle(rawText: string): PublishBundlePayload {
  let parsed: Record<string, unknown>;
  try { parsed = JSON.parse(rawText) as Record<string, unknown>; }
  catch { throw new Error("AI 發佈包 JSON 解析失敗，請確認格式正確。"); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("AI 發佈包必須為 JSON 物件。");
  const comm = parseCommSections(parsed);
  const work = parseWorkSections(parsed);
  const bundle: PublishBundlePayload = {
    bundle_title: String(parsed.bundle_title || "AI 整理批次發佈").trim(),
    source: String(parsed.source || "antigravity").trim(),
    ...comm,
    ...work,
  };
  const total = comm.announcements.length + comm.meeting_notes.length + work.tasks.length + work.phase_updates.length + work.discussions.length + work.resources.length + work.schedule_events.length;
  if (total === 0) throw new Error("AI 發佈包內沒有任何可發佈項目。");
  return bundle;
}
