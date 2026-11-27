/**
 * @file Unit & BDD acceptance tests for Junior Project Hub domain and DemoRepository (SPEC-001).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DemoRepository } from "../web/src/adapters/demoRepository.ts";
import { buildInitialDemoDataset } from "../web/src/adapters/seedBuilder.ts";
import { formatGreeting, pickDailyQuote, resolveTimePeriod } from "../web/src/domain/greetings.ts";
import { buildGoogleCalendarUrl, computePhaseBar, computeProjectSpanMetrics, generateIcsContent } from "../web/src/domain/calendar.ts";
import { resolvePhaseExecutionState } from "../web/src/domain/phaseState.ts";
import { summarizePhaseDiscussions } from "../web/src/domain/phaseDiscussions.ts";
import { buildUserNotifications, countUnreadNotifications } from "../web/src/domain/notifications.ts";
import { collectArchivedItems, filterActiveDataset } from "../web/src/domain/archive.ts";
import { searchHubDataset } from "../web/src/domain/globalSearch.ts";
import { findPeersEditingTarget, pruneStalePresence } from "../web/src/domain/presence.ts";
import { createLocalPresenceController } from "../web/src/adapters/presenceAdapter.ts";
import { buildProgressReportMarkdown, scanDueReminders } from "../web/src/domain/reports.ts";
import { computeDiffPairs, exportAuditCsv, exportAuditJson, exportAuditMarkdown, filterAuditLogs } from "../web/src/domain/audit.ts";
import { CURRENT_SCHEMA_VERSION, migrateHubDataset } from "../web/src/domain/migration.ts";
import { detectResourceCategory, toDriveEmbedUrl } from "../web/src/domain/driveUrl.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEED = JSON.parse(fs.readFileSync(path.join(ROOT, "seed/project-seed.json"), "utf-8"));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("BDD Scenario 1: Email Whitelist Gate accepts active members/advisor and rejects outsiders", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });

  await assert.rejects(() => repo.login({ email: "stranger@gmail.com" }), /白名單/);

  const session = await repo.login({ email: "s001@example.edu" });
  assert.equal(session.user.nickname, "小明");
  assert.equal(session.user.role, "admin");

  await repo.updateWhitelistEntry("s002@example.edu", { is_active: false });
  await assert.rejects(() => repo.login({ email: "s002@example.edu" }), /停用|白名單/);

  // Advisor Magic Link login works when advisor is added to whitelist
  await repo.addWhitelistEntry({
    email: "advisor@gms.ndhu.edu.tw",
    display_name: "黃老師",
    nickname: "王老師",
    default_role: "advisor",
    responsibility: "指導老師",
    is_active: true,
  });
  const adv = await repo.login({ email: "advisor@gms.ndhu.edu.tw", method: "magic_link" });
  assert.equal(adv.user.role, "advisor");
});

test("BDD Scenario 2: Dynamic 14-permission matrix enforces rules immediately and logs audit", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });

  await repo.updateMemberPermissions("s002@example.edu", {
    "tasks.delete": false,
    "announcements.pin_or_delete_any": false,
    "schedule.manage": true,
  });

  const dsAfterPerm = await repo.getDataset();
  assert.ok(dsAfterPerm.audit_logs.some((a) => a.module === "team" && a.action === "permission_change"));

  await repo.login({ email: "s002@example.edu" });
  const firstTask = dsAfterPerm.tasks[0];
  await assert.rejects(() => repo.deleteTask(firstTask.id), /權限/);

  const firstAnn = dsAfterPerm.announcements[0];
  await assert.rejects(() => repo.togglePinAnnouncement(firstAnn.id), /權限/);

  const createdEvt = await repo.createScheduleEvent({
    event_type: "advisor_meeting",
    title: "臨時進度確認 Meeting",
    start_at: "2026-12-10T14:00:00+08:00",
    end_at: "2026-12-10T15:00:00+08:00",
    location_or_meet: "https://meet.google.com/abc-defg-hij",
    agenda: "確認量表進度",
    checklist: [{ id: "chk-1", title: "帶量表印本", done: false }],
  });
  assert.equal(createdEvt.event_type, "advisor_meeting");
});

test("BDD Scenario 3: Immutable Audit Log captures Before->After diff and exports cleanly", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });

  const ds = await repo.getDataset();
  const target = ds.tasks.find((t) => t.status === "todo") || ds.tasks[0];
  await repo.updateTask(target.id, {
    status: "in_progress",
    assignees: ["s002@example.edu"],
  });

  const updated = await repo.getDataset();
  const filtered = filterAuditLogs(updated.audit_logs, {
    actorEmail: "s001@example.edu",
    module: "tasks",
  });
  assert.ok(filtered.length >= 1);
  const latest = filtered[0];
  const diffs = computeDiffPairs(latest.before_data, latest.after_data);
  assert.ok(diffs.some((d) => d.field === "status"));
  assert.equal("deleteAuditLog" in repo, false);
  assert.equal("updateAuditLog" in repo, false);

  const csv = exportAuditCsv(filtered);
  const json = exportAuditJson(filtered);
  const md = exportAuditMarkdown(filtered);
  assert.ok(csv.includes("actor_email"));
  assert.ok(JSON.parse(json).length === filtered.length);
  assert.ok(md.includes("| 時間 |"));
});

test("BDD Scenario 4: Task assign & due reminder scan generate Email Outbox records", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });

  const created = await repo.createTask({
    title: "確認 UES 量表授權信件",
    description: "寄信給原作者確認繁體中文授權",
    status: "todo",
    priority: "high",
    assignees: ["s002@example.edu"],
    tags: ["文獻", "授權"],
    due_date: "2026-11-29",
    phase_id: "phase-2",
  });
  assert.ok(created.id);

  const dsBeforeScan = await repo.getDataset();
  assert.ok(dsBeforeScan.email_outbox.some((m) => m.subject.includes("確認 UES 量表授權信件")));

  const reminders = scanDueReminders(dsBeforeScan, "2026-11-27");
  assert.ok(reminders.length >= 1);
  await repo.runDueReminderScan("2026-11-27");
  const dsAfterScan = await repo.getDataset();
  assert.ok(dsAfterScan.email_outbox.some((m) => m.trigger_type === "due_reminder"));
});

test("BDD Scenario 5: Advisor Meeting checklist, Google Calendar URL & .ics export", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });

  const evt = await repo.createScheduleEvent({
    event_type: "advisor_meeting",
    title: "系統提示詞審查 Meeting",
    start_at: "2026-12-05T14:00:00+08:00",
    end_at: "2026-12-05T15:00:00+08:00",
    location_or_meet: "https://meet.google.com/xyz-123",
    agenda: "討論安全規則",
    checklist: [
      { id: "c1", title: "清單1", done: false },
      { id: "c2", title: "清單2", done: false },
      { id: "c3", title: "清單3", done: false },
    ],
  });

  await repo.toggleEventChecklistItem(evt.id, "c1");
  await repo.toggleEventChecklistItem(evt.id, "c2");
  const ds = await repo.getDataset();
  const saved = ds.schedule_events.find((e) => e.id === evt.id);
  assert.equal(saved.checklist.filter((c) => c.done).length, 2);

  const gcalUrl = buildGoogleCalendarUrl(saved);
  assert.ok(gcalUrl.startsWith("https://calendar.google.com/calendar/render?"));
  assert.equal(new URL(gcalUrl).searchParams.get("text"), saved.title);

  const ics = generateIcsContent([saved], ds.project_settings.title);
  assert.ok(ics.includes("BEGIN:VCALENDAR"));
  assert.ok(ics.includes("BEGIN:VEVENT"));
  assert.ok(ics.includes(saved.title));
});

test("Greetings & Daily Quotes use nickname, period, special dates, and pool", () => {
  assert.equal(resolveTimePeriod(9), "morning");
  assert.equal(resolveTimePeriod(14), "afternoon");
  assert.equal(resolveTimePeriod(21), "evening");

  const ds = buildInitialDemoDataset(SEED);
  const greeting = formatGreeting(ds.project_settings.greeting_templates, "小明", 9);
  assert.equal(greeting, "早安，小明。今天想先推進哪一個階段的進度？");

  const special = pickDailyQuote(ds.project_settings.daily_quotes, "2026-11-30");
  assert.equal(special.isSpecial, true);
  assert.ok(special.text.includes("計劃書繳交日"));

  const normal1 = pickDailyQuote(ds.project_settings.daily_quotes, "2026-11-27");
  const normal2 = pickDailyQuote(ds.project_settings.daily_quotes, "2026-11-27");
  assert.equal(normal1.isSpecial, false);
  assert.equal(normal1.text, normal2.text);
  assert.ok(normal1.text.length > 5);
});

test("Gantt phase checklist stamps completed_by & completed_at and updates progress", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });

  await repo.togglePhaseChecklistItem("phase-2", "p2-1");
  const ds = await repo.getDataset();
  const phase2 = ds.phases.find((p) => p.id === "phase-2");
  const item = phase2.checklist.find((c) => c.id === "p2-1");
  assert.equal(item.completed, true);
  assert.equal(item.completed_by, "王小明");
  assert.ok(item.completed_at);

  const span = computeProjectSpanMetrics(ds.project_settings.project_start_date, ds.project_settings.project_end_date, "2026-11-27");
  assert.ok(span.totalWeeks >= 30);
  assert.ok(span.progressPct > 0 && span.progressPct < 100);

  const bar = computePhaseBar(phase2, ds.project_settings.project_start_date, ds.project_settings.project_end_date);
  assert.ok(bar.leftPct >= 0 && bar.widthPct > 0);
});

test("Report Builder, Drive URL Preview & Non-destructive Schema Migration", () => {
  const ds = buildInitialDemoDataset(SEED);
  const md = buildProgressReportMarkdown(ds, "weekly", "2026-11-27");
  assert.ok(md.includes("本週待辦事項"));
  assert.ok(md.includes("《腦中的小怪獸製造所》") || md.includes("腦中的小怪獸製造所"));

  assert.equal(
    toDriveEmbedUrl("https://docs.google.com/presentation/d/1AbCdEf/edit?usp=sharing"),
    "https://docs.google.com/presentation/d/1AbCdEf/preview",
  );
  assert.equal(
    detectResourceCategory("https://github.com/example/monster-factory"),
    "github",
  );

  const oldPayload = {
    schema_version: 0,
    tasks: [{ id: "t-custom", title: "使用者自訂任務", status: "todo", priority: "high", assignees: [], tags: [], due_date: null, subtasks: [], drive_links: [], blocked: false, blocked_reason: "", phase_id: null, created_at: "2026-11-20T00:00:00Z", updated_at: "2026-11-20T00:00:00Z" }],
  };
  const migrated = migrateHubDataset(oldPayload, ds);
  assert.equal(migrated.schema_version, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.tasks[0].title, "使用者自訂任務");
  assert.ok(migrated.phases.length === 6);
  assert.ok(migrated.report_automation_settings.weekly_report.sections.includes("weekly_todos"));

  const legacyWithPhases = {
    schema_version: 0,
    phases: [{ id: "p-legacy", order: 1, title: "舊版階段", start_date: "2027-01-01", end_date: "2027-02-01", deliverables: [], blocked: false, blocked_reason: "", checklist: [] }],
  };
  const migratedPhases = migrateHubDataset(legacyWithPhases, ds);
  assert.equal(migratedPhases.phases[0].started_early, false);
  assert.equal(migratedPhases.phases[0].started_by, null);
  assert.equal(migratedPhases.phases[0].started_at, null);
});

test("Early Phase Start: future phases can be started early for pre-work, audited, reverted, and auto-activated by checklist", async () => {
  const ds0 = buildInitialDemoDataset(SEED);
  const futurePhase = ds0.phases.find((p) => p.start_date > "2026-11-27");
  assert.ok(futurePhase, "seed must include a future phase after 2026-11-27");
  assert.equal(futurePhase.started_early, false);

  const initialState = resolvePhaseExecutionState(futurePhase, "2026-11-27");
  assert.equal(initialState.code, "upcoming");
  assert.equal(initialState.canStartEarly, true);
  assert.equal(initialState.isActive, false);

  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });

  await repo.togglePhaseEarlyStart(futurePhase.id, true);
  const dsStarted = await repo.getDataset();
  const startedPhase = dsStarted.phases.find((p) => p.id === futurePhase.id);
  assert.equal(startedPhase.started_early, true);
  assert.equal(startedPhase.started_by, "王小明");
  assert.ok(startedPhase.started_at);
  assert.equal(resolvePhaseExecutionState(startedPhase, "2026-11-27").code, "early_started");
  assert.equal(resolvePhaseExecutionState(startedPhase, "2026-11-27").canRevertEarly, true);
  assert.ok(dsStarted.audit_logs.some((a) => a.module === "phases" && a.action === "status_change" && a.target_id === futurePhase.id));

  const md = buildProgressReportMarkdown(dsStarted, "weekly", "2026-11-27");
  assert.ok(md.includes("提前執行中"));

  await repo.togglePhaseEarlyStart(futurePhase.id, false);
  const dsReverted = await repo.getDataset();
  const reverted = dsReverted.phases.find((p) => p.id === futurePhase.id);
  assert.equal(reverted.started_early, false);
  assert.equal(reverted.started_by, null);

  // Checking an item on a future phase automatically marks started_early when start_date > today
  const farFuture = {
    ...futurePhase,
    id: "phase-far-future",
    start_date: "2099-01-01",
    end_date: "2099-02-01",
    started_early: false,
    started_by: null,
    started_at: null,
  };
  const customDs = { ...dsReverted, phases: [...dsReverted.phases, farFuture] };
  const repo2 = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo2.login({ email: "s001@example.edu" });
  await repo2.importDatasetJson(JSON.stringify(customDs));
  await repo2.togglePhaseChecklistItem("phase-far-future", farFuture.checklist[0].id);
  const dsAuto = await repo2.getDataset();
  const autoPhase = dsAuto.phases.find((p) => p.id === "phase-far-future");
  assert.equal(autoPhase.started_early, true);
});

test("Soft-delete archiving keeps records in DB/storage while hiding from UI & reports, plus bidirectional linkage", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });
  const initial = await repo.getDataset();

  const targetTask = initial.tasks[0];
  const targetAnn = initial.announcements[0];
  const targetRes = initial.resources[0];

  await repo.deleteTask(targetTask.id);
  await repo.deleteAnnouncement(targetAnn.id);
  await repo.deleteResource(targetRes.id);

  const rawAfter = await repo.getDataset();
  const archivedTask = rawAfter.tasks.find((t) => t.id === targetTask.id);
  const archivedAnn = rawAfter.announcements.find((a) => a.id === targetAnn.id);
  const archivedRes = rawAfter.resources.find((r) => r.id === targetRes.id);
  assert.ok(archivedTask && archivedTask.archived_at && archivedTask.archived_by === "s001@example.edu");
  assert.ok(archivedAnn && archivedAnn.archived_at && archivedAnn.is_pinned === false);
  assert.ok(archivedRes && archivedRes.archived_at);

  const visible = filterActiveDataset(rawAfter);
  assert.equal(visible.tasks.some((t) => t.id === targetTask.id), false);
  assert.equal(visible.announcements.some((a) => a.id === targetAnn.id), false);
  assert.equal(visible.resources.some((r) => r.id === targetRes.id), false);
  assert.equal(buildProgressReportMarkdown(rawAfter, "weekly", "2026-11-27").includes(targetTask.title), false);

  // Bidirectional linkage: task linked to future phase moving to in_progress auto-starts that future phase
  const futurePhase = rawAfter.phases.find((p) => p.start_date > "2090-01-01") ?? {
    ...rawAfter.phases[rawAfter.phases.length - 1],
    id: "phase-future-sync",
    start_date: "2099-03-01",
    end_date: "2099-04-01",
    started_early: false,
    started_by: null,
    started_at: null,
  };
  await repo.importDatasetJson(JSON.stringify({ ...rawAfter, phases: [...rawAfter.phases, futurePhase] }));
  const linkedTask = await repo.createTask({ title: "未來階段前置任務", phase_id: futurePhase.id, status: "todo" });
  await repo.updateTask(linkedTask.id, { status: "in_progress" });
  const afterSync = await repo.getDataset();
  assert.equal(afterSync.phases.find((p) => p.id === futurePhase.id).started_early, true);

  // Bidirectional linkage: ScheduleEvent feedback syncs to linked MeetingNote advisor_feedback
  const evt = await repo.createScheduleEvent({
    event_type: "advisor_meeting",
    title: "雙向同步測試 Meeting",
    start_at: "2026-12-20T14:00:00+08:00",
    end_at: "2026-12-20T15:00:00+08:00",
    location_or_meet: "Google Meet",
  });
  const note = await repo.createMeetingNote({
    meeting_type: "advisor",
    title: "雙向同步會議紀錄",
    meeting_date: "2026-12-20",
    attendees: ["黃老師"],
    summary: "討論雙向同步",
    related_event_id: evt.id,
  });
  await repo.updateEventFeedback(evt.id, "王老師確認：量表授權通過");
  const afterFb = await repo.getDataset();
  assert.equal(afterFb.meeting_notes.find((m) => m.id === note.id).advisor_feedback, "王老師確認：量表授權通過");

  // Bidirectional linkage: Whitelist update syncs responsibility and role template permissions to member_profiles
  await repo.updateWhitelistEntry("s002@example.edu", { responsibility: "量表與 IRB 雙向同步負責", default_role: "admin" });
  const afterWl = await repo.getDataset();
  const profile = afterWl.member_profiles.find((m) => m.email === "s002@example.edu");
  assert.equal(profile.responsibility, "量表與 IRB 雙向同步負責");
  assert.equal(profile.role, "admin");
  assert.equal(profile.permissions["settings.manage"], true);
});

test("Per-Phase Discussions: every phase has a linked discussion with bidirectional resolution tracking", async () => {
  const ds = buildInitialDemoDataset(SEED);
  for (const ph of ds.phases) {
    assert.ok(ds.discussions.some((d) => d.phase_id === ph.id), `phase ${ph.id} must have a linked discussion`);
  }

  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });

  const created = await repo.createDiscussion("階段三前置討論", ["確認提示詞安全邊界"], "phase-3");
  assert.equal(created.phase_id, "phase-3");

  await repo.addDiscussionReply(created.id, "已完成初步安全規則確認");
  const openDs = await repo.getDataset();
  const openSummary = summarizePhaseDiscussions("phase-3", openDs.discussions);
  assert.equal(openSummary.label, "討論待解決");
  assert.ok(openSummary.openCount >= 1);
  assert.ok(openSummary.totalReplies >= 1);
  assert.ok(buildProgressReportMarkdown(openDs, "weekly", "2026-11-27").includes("討論待解決"));

  // Resolve all open phase-3 discussions bidirectionally
  for (const th of openSummary.threads.filter((t) => t.status === "open")) {
    await repo.toggleDiscussionStatus(th.id);
  }
  const resolvedDs = await repo.getDataset();
  const resolvedSummary = summarizePhaseDiscussions("phase-3", resolvedDs.discussions);
  assert.equal(resolvedSummary.label, "討論已解決");
  assert.equal(resolvedSummary.openCount, 0);
  assert.equal(resolvedSummary.primary.resolved_by, "王小明");
  assert.ok(resolvedDs.audit_logs.some((a) => a.module === "discussions" && a.action === "status_change"));

  // Legacy migration backfills phase discussions without wiping existing threads
  const legacy = { schema_version: 0, discussions: [{ id: "d-old", title: "舊討論", author_email: "s001@example.edu", status: "open", items: [], replies: [], converted_task_ids: [], created_at: "2026-11-01T00:00:00Z" }] };
  const migrated = migrateHubDataset(legacy, ds);
  assert.ok(migrated.discussions.some((d) => d.id === "d-old"));
  for (const ph of migrated.phases) {
    assert.ok(migrated.discussions.some((d) => d.phase_id === ph.id));
  }
});

test("Personal Notifications: builds per-user feed (@mentions, tasks, open phase discussions, announcements) and persists read state", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  const linSession = await repo.login({ email: "s001@example.edu" });
  const assignedTask = await repo.createTask({
    title: "請小華確認個人通知測試",
    assignees: ["s002@example.edu"],
    due_date: "2026-11-28",
    phase_id: "phase-2",
  });
  await repo.addTaskComment(assignedTask.id, "@小華 請確認這份量表", "");

  // Archive one unrelated announcement to make sure archived items never notify
  const archivedTask = await repo.createTask({
    title: "已歸檔通知應隱藏",
    assignees: ["s002@example.edu"],
  });
  await repo.deleteTask(archivedTask.id);

  // Switch to Hsu (S002)
  const hsuSession = await repo.login({ email: "s002@example.edu" });
  const ds = await repo.getDataset();
  const hsuPrefs = ds.user_preferences[hsuSession.user.email]?.read_notification_ids ?? [];
  const hsuFeed = buildUserNotifications(ds, hsuSession.user, hsuPrefs, "2026-11-27");

  assert.ok(hsuFeed.some((n) => n.category === "mention" && n.body.includes("@小華")));
  assert.ok(hsuFeed.some((n) => n.title.includes("請小華確認個人通知測試")));
  assert.equal(hsuFeed.some((n) => n.title.includes("已歸檔通知應隱藏")), false);
  assert.ok(hsuFeed.some((n) => n.category === "announcement"));
  assert.ok(hsuFeed.some((n) => n.category === "meeting"));
  assert.ok(hsuFeed.some((n) => n.category === "discussion"));

  const beforeUnread = countUnreadNotifications(hsuFeed);
  assert.equal(beforeUnread, hsuFeed.length);

  // Mark the first notification as read and verify persistence via UserPreferences
  await repo.updateUserPreferences({ read_notification_ids: [hsuFeed[0].id] });
  const dsRead = await repo.getDataset();
  const updatedFeed = buildUserNotifications(dsRead, hsuSession.user, dsRead.user_preferences[hsuSession.user.email].read_notification_ids ?? [], "2026-11-27");
  assert.equal(updatedFeed.find((n) => n.id === hsuFeed[0].id).isRead, true);
  assert.equal(countUnreadNotifications(updatedFeed), beforeUnread - 1);

  // Self-authored mentions should not appear for Lin
  const linFeed = buildUserNotifications(dsRead, linSession.user, [], "2026-11-27");
  assert.equal(linFeed.some((n) => n.category === "mention" && n.body.includes("@小華")), false);
  assert.ok(hsuFeed.some((n) => Boolean(n.targetId)), "notifications should include targetId deep link");
});

test("Collaboration Suite: Archive Restore, Global Search, Optimistic Lock, Read Ack, Task Dependencies, and Advisor Review", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });
  const initial = await repo.getDataset();

  // 1. Archive & Restore
  const archivedTarget = initial.tasks[0];
  await repo.deleteTask(archivedTarget.id);
  const withArchived = await repo.getDataset();
  const archivedList = collectArchivedItems(withArchived);
  assert.ok(archivedList.some((a) => a.entity === "tasks" && a.id === archivedTarget.id));
  await repo.restoreArchivedItem("tasks", archivedTarget.id);
  const restoredDs = await repo.getDataset();
  assert.ok(filterActiveDataset(restoredDs).tasks.some((t) => t.id === archivedTarget.id));

  // 2. Global Search across modules (excludes archived items)
  await repo.deleteTask(archivedTarget.id);
  const searchAfterArchive = searchHubDataset(await repo.getDataset(), archivedTarget.title);
  assert.equal(searchAfterArchive.some((r) => r.id === archivedTarget.id), false);
  await repo.restoreArchivedItem("tasks", archivedTarget.id);
  const searchHits = searchHubDataset(await repo.getDataset(), "小怪獸");
  assert.ok(searchHits.length >= 1 && searchHits.every((r) => r.targetView && r.id));

  // 3. Optimistic Concurrency Lock on task updates
  await assert.rejects(
    () => repo.updateTask(archivedTarget.id, { title: "衝突覆蓋測試", expected_updated_at: "1999-01-01T00:00:00Z" }),
    /衝突/,
  );

  // 4. Read Acknowledgement on Announcements & Meetings
  const annId = initial.announcements[0].id;
  const meetId = initial.meeting_notes[0].id;
  await repo.acknowledgeItem("announcements", annId);
  await repo.acknowledgeItem("announcements", annId);
  await repo.acknowledgeItem("meeting_notes", meetId);
  const ackedDs = await repo.getDataset();
  assert.deepEqual(ackedDs.announcements.find((a) => a.id === annId).acknowledged_by.filter((e) => e === "s001@example.edu"), ["s001@example.edu"]);
  assert.ok(ackedDs.meeting_notes.find((m) => m.id === meetId).acknowledged_by.includes("s001@example.edu"));

  // 5. Upstream Task Dependencies notify downstream assignee once unblocked
  const upstream = await repo.createTask({ title: "前置量表授權取得", assignees: ["s001@example.edu"], status: "todo" });
  const downstream = await repo.createTask({
    title: "下游 IRB 正式送審",
    assignees: ["s002@example.edu"],
    status: "todo",
    blocked_by_task_ids: [upstream.id],
  });
  await repo.updateTask(upstream.id, { status: "done" });
  const depDs = await repo.getDataset();
  const hsuProfile = depDs.member_profiles.find((m) => m.email === "s002@example.edu");
  const depFeed = buildUserNotifications(depDs, hsuProfile, [], "2026-11-27");
  assert.ok(depFeed.some((n) => n.id.includes(downstream.id) && n.body.includes("前置任務已全部完成")));

  // 6. Advisor Review Queue enforces advisor/admin role and persists review feedback
  await repo.login({ email: "s004@example.edu" });
  await assert.rejects(() => repo.submitAdvisorReview("phases", "phase-2", "approved", "組員不能代審"), /權限/);
  await repo.login({ email: "advisor@example.edu", method: "magic_link" });
  await repo.submitAdvisorReview("phases", "phase-2", "approved", "研究問題意識明確，可進入設計階段");
  const reviewedDs = await repo.getDataset();
  const phase2 = reviewedDs.phases.find((p) => p.id === "phase-2");
  assert.equal(phase2.advisor_review_status, "approved");
  assert.ok(phase2.advisor_review_note.includes("研究問題意識明確"));
});

test("Real-Time Presence: tracks online members, active views, editing targets, and collision warnings", () => {
  const now = 1_700_000_000_000;
  const active = pruneStalePresence([
    { session_id: "s1", email: "s001@example.edu", display_name: "王小明", nickname: "小明", role: "admin", view: "tasks", view_label: "任務看板", editing_target_id: "task-1", editing_target_title: "IRB 送審", last_seen_at: now - 5_000 },
    { session_id: "s1-old", email: "s001@example.edu", display_name: "王小明", nickname: "小明", role: "admin", view: "overview", view_label: "總覽與圖表", editing_target_id: null, editing_target_title: null, last_seen_at: now - 15_000 },
    { session_id: "s2", email: "s002@example.edu", display_name: "陳小華", nickname: "小華", role: "member", view: "tasks", view_label: "任務看板", editing_target_id: "task-1", editing_target_title: "IRB 送審", last_seen_at: now - 2_000 },
    { session_id: "s3-stale", email: "s004@example.edu", display_name: "黃詩婷", nickname: "詩婷", role: "member", view: "schedule", view_label: "甘特與日程", editing_target_id: null, editing_target_title: null, last_seen_at: now - 60_000 },
  ], now, 30_000);

  assert.equal(active.length, 2);
  assert.equal(active.find((m) => m.email === "s001@example.edu").editing_target_id, "task-1");

  const conflictsForHsu = findPeersEditingTarget(active, "task-1", "s002@example.edu");
  assert.equal(conflictsForHsu.length, 1);
  assert.equal(conflictsForHsu[0].nickname, "小明");

  const storage = createMemoryStorage();
  const c1 = createLocalPresenceController({ sessionId: "tab-1", storage });
  const c2 = createLocalPresenceController({ sessionId: "tab-2", storage });
  let latestPeers = [];
  const unsub = c1.subscribe((peers) => { latestPeers = peers; });

  c1.update({ session_id: "tab-1", email: "s001@example.edu", display_name: "王小明", nickname: "小明", role: "admin", view: "tasks", view_label: "任務看板", editing_target_id: "task-2", editing_target_title: "量表授權" });
  c2.update({ session_id: "tab-2", email: "s002@example.edu", display_name: "陳小華", nickname: "小華", role: "member", view: "tasks", view_label: "任務看板", editing_target_id: "task-2", editing_target_title: "量表授權" });
  c1.update({ session_id: "tab-1", email: "s001@example.edu", display_name: "王小明", nickname: "小明", role: "admin", view: "tasks", view_label: "任務看板", editing_target_id: "task-2", editing_target_title: "量表授權" });

  assert.equal(latestPeers.length, 2);
  assert.equal(findPeersEditingTarget(latestPeers, "task-2", "s001@example.edu").length, 1);

  c2.leave();
  c1.update({ session_id: "tab-1", email: "s001@example.edu", display_name: "王小明", nickname: "小明", role: "admin", view: "overview", view_label: "總覽與圖表", editing_target_id: null, editing_target_title: null });
  assert.equal(latestPeers.length, 1);
  unsub();
  c1.leave();
});
