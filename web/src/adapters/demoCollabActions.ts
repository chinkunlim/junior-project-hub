/**
 * @file Pure dataset mutation helpers for DemoRepository phases, schedule, meetings, discussions, announcements, and resources.
 */
import { assertSafeHttpUrl, detectResourceCategory } from "../domain/driveUrl.ts";
import { canModifyAnnouncement, hasPermission } from "../domain/permissions.ts";
import type {
  Announcement,
  Discussion,
  HubDataset,
  MeetingNote,
  MemberProfile,
  ResourceItem,
  ScheduleEvent,
} from "../domain/types.ts";
import { appendAudit, enqueueOutbox, nextId } from "./demoMutations.ts";
import type { CreateAnnouncementInput, CreateEventInput, CreateMeetingInput, CreateResourceInput } from "./repository.ts";

/**
 * Toggle a phase checklist item and stamp `completed_by` and `completed_at`.
 * @param dataset Current dataset.
 * @param actor Active member.
 * @param phaseId Phase ID.
 * @param itemId Checklist item ID.
 * @returns Updated HubDataset.
 */
export function applyTogglePhaseItem(
  dataset: HubDataset,
  actor: MemberProfile,
  phaseId: string,
  itemId: string,
): HubDataset {
  let itemTitle = itemId;
  let beforeDone = false;
  let afterDone = false;
  const today = new Date().toISOString().slice(0, 10);
  const phases = dataset.phases.map((p) => (p.id !== phaseId ? p : {
    ...p,
    started_early: p.started_early,
    checklist: p.checklist.map((c) => {
      if (c.id !== itemId) return c;
      itemTitle = c.title;
      beforeDone = c.completed;
      afterDone = !c.completed;
      return { ...c, completed: afterDone, completed_by: afterDone ? actor.display_name : null, completed_at: afterDone ? today : null };
    }),
  })).map((p) => (p.id === phaseId && afterDone && p.start_date > today && !p.started_early
    ? { ...p, started_early: true, started_by: actor.display_name, started_at: today }
    : p));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "check_item", target_id: itemId, target_title: itemTitle,
    before_data: { completed: beforeDone }, after_data: { completed: afterDone, completed_by: afterDone ? actor.display_name : null },
    summary: `${actor.display_name} ${afterDone ? "完成" : "取消完成"}階段細項「${itemTitle}」`,
  });
}

/**
 * Create a milestone or advisor meeting event with audit entry.
 * @param dataset Current dataset.
 * @param actor Authorized member.
 * @param input Event creation input.
 * @returns Tuple of updated dataset and created ScheduleEvent.
 */
export function applyCreateEvent(
  dataset: HubDataset,
  actor: MemberProfile,
  input: CreateEventInput,
): { readonly next: HubDataset; readonly event: ScheduleEvent } {
  const evt: ScheduleEvent = {
    id: nextId("evt"), event_type: input.event_type,
    event_type_label: input.event_type_label?.trim() || undefined,
    title: input.title.trim(),
    start_at: input.start_at, end_at: input.end_at || input.start_at,
    location_or_meet: input.location_or_meet, agenda: input.agenda ?? "",
    feedback: "", checklist: input.checklist ?? [], status: "upcoming",
  };
  const next = appendAudit({ ...dataset, schedule_events: [...dataset.schedule_events, evt] }, actor, {
    module: "schedule", action: "create", target_id: evt.id, target_title: evt.title,
    before_data: null, after_data: { event_type: evt.event_type, start_at: evt.start_at },
    summary: `新增行程「${evt.title}」`,
  });
  return { next, event: evt };
}

/**
 * Remove a schedule event from the Demo dataset and record an Audit Log entry.
 * @param dataset Current HubDataset.
 * @param actor Authenticated actor performing deletion.
 * @param eventId Target ScheduleEvent ID.
 * @returns Updated HubDataset without the deleted event.
 */
export function applyDeleteEvent(dataset: HubDataset, actor: MemberProfile, eventId: string): HubDataset {
  const target = dataset.schedule_events.find((e) => e.id === eventId);
  if (!target) throw new Error(`找不到行程事件 (${eventId})`);
  const schedule_events = dataset.schedule_events.filter((e) => e.id !== eventId);
  return appendAudit({ ...dataset, schedule_events }, actor, {
    module: "schedule", action: "delete", target_id: target.id, target_title: target.title,
    before_data: { event_type: target.event_type, start_at: target.start_at }, after_data: null,
    summary: `刪除行程「${target.title}」`,
  });
}

/**
 * Edit core fields (title, dates, location, agenda, checklist, type) of an existing schedule event.
 * @param dataset Current HubDataset.
 * @param actor Authenticated actor with `schedule.manage`.
 * @param eventId Target ScheduleEvent ID.
 * @param patch Partial ScheduleEvent fields to update.
 * @returns Updated HubDataset with Audit Log entry.
 */
export function applyEditScheduleEvent(
  dataset: HubDataset,
  actor: MemberProfile,
  eventId: string,
  patch: Partial<Omit<ScheduleEvent, "id">>,
): HubDataset {
  const target = dataset.schedule_events.find((e) => e.id === eventId);
  if (!target) throw new Error(`找不到行程事件 (${eventId})`);
  const updated: ScheduleEvent = { ...target, ...patch };
  const schedule_events = dataset.schedule_events.map((e) => (e.id === eventId ? updated : e));
  return appendAudit({ ...dataset, schedule_events }, actor, {
    module: "schedule", action: "update", target_id: target.id, target_title: updated.title,
    before_data: { title: target.title, start_at: target.start_at, location_or_meet: target.location_or_meet },
    after_data: { title: updated.title, start_at: updated.start_at, location_or_meet: updated.location_or_meet },
    summary: `編輯行程「${updated.title}」`,
  });
}

/**
 * Create a meeting note and sync advisor feedback if linked to a schedule event.
 * @param dataset Current dataset.
 * @param actor Authorized member.
 * @param input Meeting note fields.
 * @returns Tuple of updated dataset and created MeetingNote.
 */
export function applyCreateMeeting(
  dataset: HubDataset,
  actor: MemberProfile,
  input: CreateMeetingInput,
): { readonly next: HubDataset; readonly note: MeetingNote } {
  const note: MeetingNote = {
    id: nextId("meet"), meeting_type: input.meeting_type, title: input.title.trim(),
    meeting_date: input.meeting_date, attendees: input.attendees, summary: input.summary,
    advisor_feedback: input.advisor_feedback ?? "", related_event_id: input.related_event_id ?? null,
    action_items: (input.action_items ?? []).map((a) => ({ ...a, converted_task_id: null })),
    created_by: actor.email, created_at: new Date().toISOString(),
  };
  const schedule_events = note.related_event_id && note.advisor_feedback
    ? dataset.schedule_events.map((e) => (e.id === note.related_event_id ? { ...e, feedback: note.advisor_feedback } : e))
    : dataset.schedule_events;
  const next = appendAudit({ ...dataset, meeting_notes: [note, ...dataset.meeting_notes], schedule_events }, actor, {
    module: "meetings", action: "create", target_id: note.id, target_title: note.title,
    before_data: null, after_data: { meeting_type: note.meeting_type, meeting_date: note.meeting_date },
    summary: `新增會議紀錄「${note.title}」`,
  });
  return { next, note };
}

/**
 * Create a discussion thread or append a reply with audit logging.
 * @param dataset Current dataset.
 * @param actor Active member.
 * @param title Topic title.
 * @param items Decision points.
 * @param phaseId Optional linked project phase ID.
 * @returns Tuple of updated dataset and created Discussion.
 */
export function applyCreateDiscussion(
  dataset: HubDataset,
  actor: MemberProfile,
  title: string,
  items: readonly string[],
  phaseId: string | null = null,
): { readonly next: HubDataset; readonly disc: Discussion } {
  const disc: Discussion = {
    id: nextId("disc"), title: title.trim(), author_email: actor.email, status: "open",
    items: [...items], replies: [], converted_task_ids: [], created_at: new Date().toISOString(),
    phase_id: phaseId ?? null, resolved_by: null, resolved_at: null,
  };
  const next = appendAudit({ ...dataset, discussions: [disc, ...dataset.discussions] }, actor, {
    module: "discussions", action: "create", target_id: disc.id, target_title: disc.title,
    before_data: null, after_data: { items: disc.items, phase_id: disc.phase_id }, summary: `發起討論「${disc.title}」`,
  });
  return { next, disc };
}

/**
 * Create an announcement and enqueue pinned email notifications if enabled.
 * @param dataset Current dataset.
 * @param actor Authorized member.
 * @param input Announcement payload.
 * @returns Tuple of updated dataset and created Announcement.
 */
export function applyCreateAnnouncement(
  dataset: HubDataset,
  actor: MemberProfile,
  input: CreateAnnouncementInput,
): { readonly next: HubDataset; readonly ann: Announcement } {
  const ann: Announcement = {
    id: nextId("ann"), title: input.title.trim(), body: input.body.trim(),
    category: input.category || "團隊公告", is_pinned: Boolean(input.is_pinned),
    author_email: actor.email, author_name: actor.display_name, created_at: new Date().toISOString(),
  };
  let next: HubDataset = { ...dataset, announcements: [ann, ...dataset.announcements] };
  const cfg = dataset.email_automation_settings;
  if (ann.is_pinned && cfg.enabled && cfg.notify_on_pinned_announcement) {
    const recipients = dataset.allowed_emails.filter((a) => a.is_active).map((a) => a.email);
    next = enqueueOutbox(next, { trigger_type: "pinned_announcement", recipients, subject: `${cfg.subject_prefix} [置頂公告] ${ann.title}`, body: ann.body, status: "queued_demo" });
  }
  next = appendAudit(next, actor, {
    module: "announcements", action: "create", target_id: ann.id, target_title: ann.title,
    before_data: null, after_data: { is_pinned: ann.is_pinned, category: ann.category }, summary: `發佈公告「${ann.title}」`,
  });
  return { next, ann };
}

/**
 * Toggle pin state or delete an announcement with permission enforcement.
 * @param dataset Current dataset.
 * @param actor Active member.
 * @param announcementId Target announcement ID.
 * @param mode Action type (`pin` or `delete`).
 * @returns Updated HubDataset.
 */
export function applyModifyAnnouncement(
  dataset: HubDataset,
  actor: MemberProfile | null,
  announcementId: string,
  mode: "pin" | "delete",
): HubDataset {
  const target = dataset.announcements.find((a) => a.id === announcementId);
  if (!target) return dataset;
  if (!canModifyAnnouncement(actor, target)) throw new Error("權限不足：無法修改或刪除公告。");
  if (mode === "delete") {
    const now = new Date().toISOString();
    const announcements = dataset.announcements.map((a) => (
      a.id === announcementId ? { ...a, is_pinned: false, archived_at: now, archived_by: actor!.email } : a
    ));
    return appendAudit({ ...dataset, announcements }, actor!, {
      module: "announcements", action: "delete", target_id: target.id, target_title: target.title,
      before_data: { title: target.title, archived_at: null },
      after_data: { archived_at: now, archived_by: actor!.email },
      summary: `歸檔封存公告「${target.title}」（資料庫保留、介面隱藏）`,
    });
  }
  const nextPinned = !target.is_pinned;
  const announcements = dataset.announcements.map((a) => (a.id === announcementId ? { ...a, is_pinned: nextPinned } : a));
  return appendAudit({ ...dataset, announcements }, actor!, {
    module: "announcements", action: "update", target_id: target.id, target_title: target.title,
    before_data: { is_pinned: target.is_pinned }, after_data: { is_pinned: nextPinned }, summary: `${nextPinned ? "置頂" : "取消置頂"}公告「${target.title}」`,
  });
}

/**
 * Create a Drive/GitHub resource entry with audit logging.
 * @param dataset Current dataset.
 * @param actor Authorized member.
 * @param input Resource metadata.
 * @returns Tuple of updated dataset and created ResourceItem.
 */
export function applyCreateResource(
  dataset: HubDataset,
  actor: MemberProfile,
  input: CreateResourceInput,
): { readonly next: HubDataset; readonly item: ResourceItem } {
  const safeUrl = assertSafeHttpUrl(input.url, "資源連結");
  const item: ResourceItem = {
    id: nextId("res"), title: input.title.trim(), category: input.category ?? detectResourceCategory(safeUrl),
    url: safeUrl, description: input.description ?? "", source: input.source ?? "manual",
    added_by: actor.email, updated_at: new Date().toISOString(),
  };
  const next = appendAudit({ ...dataset, resources: [item, ...dataset.resources] }, actor, {
    module: "resources", action: "create", target_id: item.id, target_title: item.title,
    before_data: null, after_data: { url: item.url, category: item.category }, summary: `新增資源「${item.title}」`,
  });
  return { next, item };
}

/**
 * Mark or clear blocked state on a project phase.
 * @param dataset Current dataset.
 * @param actor Authorized member.
 * @param phaseId Phase ID.
 * @param blocked Blocked flag.
 * @param reason Blocked reason.
 * @returns Updated HubDataset.
 */
export function applyTogglePhaseBlocked(
  dataset: HubDataset,
  actor: MemberProfile,
  phaseId: string,
  blocked: boolean,
  reason: string,
): HubDataset {
  const target = dataset.phases.find((p) => p.id === phaseId);
  if (!target) return dataset;
  const phases = dataset.phases.map((p) => (p.id === phaseId ? { ...p, blocked, blocked_reason: reason } : p));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "update", target_id: phaseId, target_title: target.title,
    before_data: { blocked: target.blocked }, after_data: { blocked, reason }, summary: `更新階段「${target.title}」卡關狀態`,
  });
}

/**
 * Mark or revert early execution of a future phase for pre-work with audit logging.
 * @param dataset Current dataset.
 * @param actor Active member requesting early phase start.
 * @param phaseId Phase ID.
 * @param started True to mark as early started; false to revert.
 * @returns Updated HubDataset.
 */
export function applyTogglePhaseEarlyStart(
  dataset: HubDataset,
  actor: MemberProfile | null,
  phaseId: string,
  started: boolean,
): HubDataset {
  if (!actor || (!hasPermission(actor, "tasks.edit_own") && !hasPermission(actor, "schedule.manage"))) {
    throw new Error("權限不足：目前角色無法切換階段執行狀態。");
  }
  const target = dataset.phases.find((p) => p.id === phaseId);
  if (!target) return dataset;
  const today = new Date().toISOString().slice(0, 10);
  const nextBy = started ? actor.display_name : null;
  const nextAt = started ? today : null;
  const phases = dataset.phases.map((p) => (
    p.id === phaseId ? { ...p, started_early: started, started_by: nextBy, started_at: nextAt } : p
  ));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases",
    action: "status_change",
    target_id: phaseId,
    target_title: target.title,
    before_data: { started_early: target.started_early, started_by: target.started_by },
    after_data: { started_early: started, started_by: nextBy, started_at: nextAt },
    summary: started
      ? `${actor.display_name} 提前啟動未來階段「${target.title}」進行前置作業`
      : `${actor.display_name} 將階段「${target.title}」恢復為未來階段`,
  });
}

/**
 * Append a reply or toggle resolved status on a discussion thread.
 * @param dataset Current dataset.
 * @param actor Active member.
 * @param discussionId Discussion ID.
 * @param replyBody Optional reply text (when omitted, toggles status).
 * @returns Updated HubDataset.
 */
export function applyUpdateDiscussion(
  dataset: HubDataset,
  actor: MemberProfile,
  discussionId: string,
  replyBody: string | null,
): HubDataset {
  const target = dataset.discussions.find((d) => d.id === discussionId);
  if (!target) return dataset;
  if (replyBody !== null) {
    const reply = { id: nextId("rep"), author_email: actor.email, author_name: actor.display_name, body: replyBody.trim(), created_at: new Date().toISOString() };
    const discussions = dataset.discussions.map((d) => (d.id === discussionId ? { ...d, replies: [...d.replies, reply] } : d));
    return appendAudit({ ...dataset, discussions }, actor, {
      module: "discussions", action: "update", target_id: target.id, target_title: target.title,
      before_data: null, after_data: { reply: reply.body }, summary: `回覆討論「${target.title}」`,
    });
  }
  if (!hasPermission(actor, "meetings.manage") && !hasPermission(actor, "tasks.edit_own")) {
    throw new Error("權限不足：無法變更討論解決狀態。");
  }
  const nextStatus = target.status === "open" ? "resolved" : "open";
  const resolvedBy = nextStatus === "resolved" ? actor.display_name : null;
  const resolvedAt = nextStatus === "resolved" ? new Date().toISOString() : null;
  const discussions = dataset.discussions.map((d) => (
    d.id === discussionId ? { ...d, status: nextStatus as Discussion["status"], resolved_by: resolvedBy, resolved_at: resolvedAt } : d
  ));
  return appendAudit({ ...dataset, discussions }, actor, {
    module: "discussions", action: "status_change", target_id: target.id, target_title: target.title,
    before_data: { status: target.status }, after_data: { status: nextStatus, resolved_by: resolvedBy },
    summary: `將討論「${target.title}」標記為 ${nextStatus === "resolved" ? "已解決" : "待解決"}`,
  });
}

/**
 * Update a resource description/comment or category in the Demo dataset.
 * @param dataset Current dataset.
 * @param actor Authorized member.
 * @param resourceId Resource ID.
 * @param patch Updated description or category.
 * @returns Updated HubDataset with Audit Log entry.
 */
export function applyUpdateResource(
  dataset: HubDataset,
  actor: MemberProfile,
  resourceId: string,
  patch: { readonly description?: string; readonly category?: ResourceItem["category"] },
): HubDataset {
  const target = dataset.resources.find((r) => r.id === resourceId);
  if (!target) return dataset;
  const resources = dataset.resources.map((r) => (r.id === resourceId ? { ...r, ...patch } : r));
  return appendAudit({ ...dataset, resources }, actor, {
    module: "resources", action: "update", target_id: target.id, target_title: target.title,
    before_data: { description: target.description }, after_data: patch,
    summary: `更新資源備註「${target.title}」`,
  });
}

export function applyManagePhaseChecklist(
  dataset: HubDataset,
  actor: MemberProfile,
  action: { readonly op: "add"; readonly phaseId: string; readonly title: string }
    | { readonly op: "edit"; readonly phaseId: string; readonly itemId: string; readonly title: string }
    | { readonly op: "delete"; readonly phaseId: string; readonly itemId: string },
): HubDataset {
  const target = dataset.phases.find((p) => p.id === action.phaseId);
  if (!target) return dataset;
  let nextChecklist = [...target.checklist];
  let summary = "";
  if (action.op === "add") {
    const clean = action.title.trim();
    if (!clean) throw new Error("階段細項不可為空白");
    nextChecklist.push({ id: nextId("chk"), title: clean, owner_email: actor.email, completed: false, completed_by: null, completed_at: null });
    summary = `新增階段細項「${clean}」`;
  } else if (action.op === "edit") {
    const clean = action.title.trim();
    if (!clean) throw new Error("階段細項不可為空白");
    nextChecklist = nextChecklist.map((c) => (c.id === action.itemId ? { ...c, title: clean } : c));
    summary = `編輯階段細項「${clean}」`;
  } else {
    const removed = nextChecklist.find((c) => c.id === action.itemId);
    nextChecklist = nextChecklist.filter((c) => c.id !== action.itemId);
    summary = `刪除階段細項「${removed?.title ?? action.itemId}」`;
  }
  const phases = dataset.phases.map((p) => (p.id === action.phaseId ? { ...p, checklist: nextChecklist } : p));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "update", target_id: target.id, target_title: target.title,
    before_data: null, after_data: { op: action.op }, summary,
  });
}

/**
 * Reorder checklist items within a phase and update `order_index`.
 * @param dataset Current HubDataset.
 * @param actor Authorized member.
 * @param phaseId Target phase ID.
 * @param orderedItemIds Checklist item IDs in desired order.
 * @returns Updated HubDataset.
 */
export function applyReorderPhaseChecklist(
  dataset: HubDataset,
  actor: MemberProfile,
  phaseId: string,
  orderedItemIds: readonly string[],
): HubDataset {
  const target = dataset.phases.find((p) => p.id === phaseId);
  if (!target) return dataset;
  const byId = new Map(target.checklist.map((item) => [item.id, item]));
  const nextChecklist = orderedItemIds
    .map((id, idx) => {
      const item = byId.get(id);
      return item ? { ...item, order_index: idx } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  const phases = dataset.phases.map((p) => (p.id === phaseId ? { ...p, checklist: nextChecklist } : p));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "update", target_id: target.id, target_title: target.title,
    before_data: null, after_data: { orderedItemIds }, summary: `調整階段「${target.title}」細項排序`,
  });
}

/**
 * Update a phase's title and deliverables list in Demo Mode.
 * @param dataset Current HubDataset.
 * @param actor Authorized member.
 * @param phaseId Target phase ID.
 * @param title Updated phase title.
 * @param deliverables Updated deliverables list.
 * @returns Updated HubDataset.
 */
export function applyUpdatePhaseDetails(
  dataset: HubDataset,
  actor: MemberProfile,
  phaseId: string,
  title: string,
  deliverables: readonly string[],
): HubDataset {
  const cleanTitle = title.trim();
  if (!cleanTitle) throw new Error("階段名稱不可為空白");
  const target = dataset.phases.find((p) => p.id === phaseId);
  if (!target) return dataset;
  const cleanDeliverables = deliverables.map((d) => d.trim()).filter(Boolean);
  const phases = dataset.phases.map((p) => (
    p.id === phaseId ? { ...p, title: cleanTitle, deliverables: cleanDeliverables } : p
  ));
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "update", target_id: target.id, target_title: cleanTitle,
    before_data: { title: target.title, deliverables: target.deliverables },
    after_data: { title: cleanTitle, deliverables: cleanDeliverables },
    summary: `更新階段「${cleanTitle}」名稱與交付項目`,
  });
}

/**
 * Reorder project phases and reassign 1-based `order` values in Demo Mode.
 * @param dataset Current HubDataset.
 * @param actor Authorized member.
 * @param orderedPhaseIds Phase IDs in desired display order.
 * @returns Updated HubDataset.
 */
export function applyReorderPhases(
  dataset: HubDataset,
  actor: MemberProfile,
  orderedPhaseIds: readonly string[],
): HubDataset {
  const byId = new Map(dataset.phases.map((p) => [p.id, p]));
  const phases = orderedPhaseIds
    .map((id, idx) => {
      const p = byId.get(id);
      return p ? { ...p, order: idx + 1 } : null;
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);
  if (phases.length !== dataset.phases.length) return dataset;
  return appendAudit({ ...dataset, phases }, actor, {
    module: "phases", action: "update", target_id: "phases", target_title: "專案階段排序",
    before_data: null, after_data: { orderedPhaseIds }, summary: "調整專案階段順序",
  });
}

/**
 * Delete a resource entry with audit logging.
 * @param dataset Current dataset.
 * @param actor Authorized member.
 * @param resourceId Resource ID.
 * @returns Updated HubDataset.
 */
export function applyDeleteResource(dataset: HubDataset, actor: MemberProfile, resourceId: string): HubDataset {
  const target = dataset.resources.find((r) => r.id === resourceId);
  if (!target || target.archived_at) return dataset;
  const now = new Date().toISOString();
  const resources = dataset.resources.map((r) => (
    r.id === resourceId ? { ...r, archived_at: now, archived_by: actor.email } : r
  ));
  return appendAudit({ ...dataset, resources }, actor, {
    module: "resources", action: "delete", target_id: target.id, target_title: target.title,
    before_data: { url: target.url, archived_at: null },
    after_data: { archived_at: now, archived_by: actor.email },
    summary: `歸檔封存資源「${target.title}」（資料庫保留、介面隱藏）`,
  });
}

/**
 * Toggle a schedule event checklist item or update advisor feedback.
 * @param dataset Current dataset.
 * @param actor Active member.
 * @param eventId Target event ID.
 * @param change Object with either `itemId` or `feedback`.
 * @returns Updated HubDataset.
 */
export function applyUpdateScheduleEvent(
  dataset: HubDataset,
  actor: MemberProfile,
  eventId: string,
  change: { readonly itemId?: string; readonly feedback?: string },
): HubDataset {
  const target = dataset.schedule_events.find((e) => e.id === eventId);
  if (!target) return dataset;
  if (change.itemId) {
    const schedule_events = dataset.schedule_events.map((e) => (e.id !== eventId ? e : {
      ...e, checklist: e.checklist.map((c) => (c.id === change.itemId ? { ...c, done: !c.done } : c)),
    }));
    return appendAudit({ ...dataset, schedule_events }, actor, {
      module: "schedule", action: "check_item", target_id: eventId, target_title: target.title,
      before_data: null, after_data: { itemId: change.itemId }, summary: `更新「${target.title}」會前準備清單`,
    });
  }
  const feedback = change.feedback ?? "";
  const schedule_events = dataset.schedule_events.map((e) => (e.id === eventId ? { ...e, feedback } : e));
  const meeting_notes = dataset.meeting_notes.map((m) => (
    m.related_event_id === eventId ? { ...m, advisor_feedback: feedback } : m
  ));
  return appendAudit({ ...dataset, schedule_events, meeting_notes }, actor, {
    module: "schedule", action: "update", target_id: eventId, target_title: target.title,
    before_data: { feedback: target.feedback }, after_data: { feedback }, summary: `更新「${target.title}」指導老師回饋並同步會議紀錄`,
  });
}
