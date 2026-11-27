/**
 * @file High-volume seeded functional verification, human misoperation resilience, and AppSec red-team tests.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createLocalPresenceController } from "../web/src/adapters/presenceAdapter.ts";
import { DemoRepository } from "../web/src/adapters/demoRepository.ts";
import { SupabaseRepository } from "../web/src/adapters/supabaseRepository.ts";
import { collectArchivedItems, filterActiveDataset } from "../web/src/domain/archive.ts";
import { buildBundleFromWizard } from "../web/src/domain/bundleTemplates.ts";
import { computeProjectSpanMetrics, generateIcsContent } from "../web/src/domain/calendar.ts";
import { assertSafeHttpUrl, isSafeHttpUrl } from "../web/src/domain/driveUrl.ts";
import { searchHubDataset } from "../web/src/domain/globalSearch.ts";
import { buildUserNotifications } from "../web/src/domain/notifications.ts";
import { summarizePhaseDiscussions } from "../web/src/domain/phaseDiscussions.ts";
import { resolvePhaseExecutionState } from "../web/src/domain/phaseState.ts";
import { findPeersEditingTarget } from "../web/src/domain/presence.ts";
import { parsePublishBundle } from "../web/src/domain/publishBundle.ts";
import { buildProgressReportMarkdown } from "../web/src/domain/reports.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEED = JSON.parse(fs.readFileSync(path.join(ROOT, "seed/project-seed.json"), "utf-8"));
const ADMIN_EMAIL = "s001@example.edu";
const MEMBER_EMAIL = "s002@example.edu";
const ADVISOR_EMAIL = "advisor@example.edu";

/**
 * Create an isolated in-memory StorageLike instance pre-loaded with optional initial key/value pairs.
 * @param initial Optional key-value entries to pre-seed storage.
 * @returns StorageLike test double and backing Map.
 */
function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

test("Seeding: high-volume data pump validates all collaborative workflows, search, notifications, reports, and undo", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: ADMIN_EMAIL });
  const initialDs = await repo.getDataset();
  const phaseIds = initialDs.phases.map((p) => p.id);

  const createdTaskIds = [];
  for (let i = 0; i < 40; i += 1) {
    const t = await repo.createTask({
      title: `灌資料驗證任務-${i + 1}`,
      description: i % 5 === 0 ? "含 CJK 與 Edge Case [測試]" : "",
      priority: i % 3 === 0 ? "high" : "medium",
      assignees: [i % 2 === 0 ? ADMIN_EMAIL : MEMBER_EMAIL],
      due_date: i % 4 === 0 ? "2026-10-15" : "2027-01-20",
      phase_id: phaseIds[i % phaseIds.length],
      drive_links: ["https://drive.google.com/file/d/seed-check/view"],
    });
    createdTaskIds.push(t.id);
    if (i % 4 === 0) await repo.addTaskComment(t.id, "請 @小明 協助確認 @測試 細節", "https://example.com/shot.png");
  }
  for (let i = 0; i < 12; i += 1) {
    await repo.createAnnouncement({ title: `灌入公告-${i + 1}`, body: "測試大量公告與置頂排序", category: "測試", is_pinned: i === 0 });
    await repo.createDiscussion(`階段討論測試-${i + 1}`, ["確認選項 A", "確認選項 B"], phaseIds[i % phaseIds.length]);
    await repo.createResource({ title: `雲端文獻-${i + 1}`, url: `https://drive.google.com/file/d/ref-${i}/view` });
  }

  const wizardBundle = parsePublishBundle(buildBundleFromWizard({
    bundleTitle: "第 14 週表單整合包",
    announcementTitle: "Wizard 發佈公告",
    announcementBody: "同步測試整包撤銷",
    taskLines: "Wizard 任務一\nWizard 任務二\nWizard 任務三",
    phaseId: phaseIds[1],
    priority: "high",
    assignees: [MEMBER_EMAIL],
    resourceTitle: "Wizard 簡報連結",
    resourceUrl: "https://docs.google.com/presentation/d/wiz/edit",
  }));
  const bundleResult = await repo.importPublishBundle(wizardBundle);
  assert.equal(bundleResult.tasks, 3);
  assert.equal(bundleResult.created_ids?.tasks.length, 3);

  const fullDs = await repo.getDataset();
  assert.equal(fullDs.tasks.length >= 55, true);
  assert.equal(searchHubDataset(fullDs, "Wizard").length >= 4, true);
  assert.equal(buildUserNotifications(fullDs, (await repo.getSession()).user, [], "2026-11-27").length > 0, true);
  assert.equal(summarizePhaseDiscussions(phaseIds[1], fullDs.discussions).openCount >= 2, true);
  assert.match(buildProgressReportMarkdown(fullDs, "weekly", "2026-11-27"), /腦中的小怪獸製造所/);
  assert.match(generateIcsContent(fullDs.schedule_events, fullDs.project_settings.title), /BEGIN:VCALENDAR/);
  assert.ok(computeProjectSpanMetrics(fullDs.project_settings.project_start_date, fullDs.project_settings.project_end_date, "2026-11-27").totalWeeks > 10);

  // One-click soft-archive undo for imported wizard bundle
  for (const id of bundleResult.created_ids.tasks) await repo.deleteTask(id);
  for (const id of bundleResult.created_ids.announcements) await repo.deleteAnnouncement(id);
  for (const id of bundleResult.created_ids.resources) await repo.deleteResource(id);
  const afterUndo = await repo.getDataset();
  assert.equal(filterActiveDataset(afterUndo).tasks.some((t) => t.title === "Wizard 任務一"), false);
  assert.equal(collectArchivedItems(afterUndo).some((a) => a.title === "Wizard 任務一"), true);

  // Round-trip JSON backup export & import + due reminder scan + report archive + presence conflict
  const exported = await repo.exportDatasetJson();
  await repo.importDatasetJson(exported);
  await repo.runDueReminderScan("2026-11-27");
  const weekly = await repo.generateAndArchiveReport("weekly", "2026-11-27");
  assert.equal(weekly.report_type, "weekly");
  assert.equal(resolvePhaseExecutionState(afterUndo.phases[afterUndo.phases.length - 1], "2026-11-27").canStartEarly, true);

  const p1 = createLocalPresenceController({ sessionId: "s1", storage: createMemoryStorage() });
  let seen = [];
  p1.subscribe((peers) => { seen = peers; });
  p1.update({ email: MEMBER_EMAIL, display_name: "組員", nickname: "組員", role: "member", view: "tasks", view_label: "任務看板", editing_target_id: createdTaskIds[0], editing_target_title: "T" });
  assert.equal(findPeersEditingTarget(seen, createdTaskIds[0], ADMIN_EMAIL).length, 1);
  p1.leave();
});

test("Misoperation resilience: recovers corrupt storage, blocks invalid dates/empty inputs/locks, ensures idempotency", async () => {
  const corruptStorage = createMemoryStorage({ jph_demo_data_v1: "{not-valid-json!!!" });
  const repo = new DemoRepository({ seed: SEED, storage: corruptStorage });
  await repo.login({ email: ADMIN_EMAIL });
  const recovered = await repo.getDataset();
  assert.equal(recovered.phases.length, 6);

  await assert.rejects(() => repo.createTask({ title: "   " }), /不可為空白/);
  const t = await repo.createTask({ title: "並發鎖測試" });
  await assert.rejects(() => repo.updateTask(t.id, { title: "   " }), /不可為空白/);
  await assert.rejects(() => repo.updateTask(t.id, { status: "done", expected_updated_at: "1999-01-01T00:00:00Z" }), /資料衝突/);
  await assert.rejects(() => repo.updatePhaseDates(recovered.phases[0].id, "2026-12-01", "2026-11-01"), /開始日不得晚於結束日/);
  await assert.rejects(() => repo.importDatasetJson("{bad"), /JSON/);

  const ann = await repo.createAnnouncement({ title: "重複確認測試", body: "內容", category: "通知" });
  await repo.acknowledgeItem("announcements", ann.id);
  await repo.acknowledgeItem("announcements", ann.id);
  const ackList = (await repo.getDataset()).announcements.find((a) => a.id === ann.id).acknowledged_by;
  assert.equal(ackList.filter((e) => e === ADMIN_EMAIL).length, 1);

  await repo.deleteAnnouncement(ann.id);
  await repo.deleteAnnouncement(ann.id);
  await repo.logout();
  await assert.rejects(() => repo.createTask({ title: "未登入操作" }), /請先透過 Email 白名單登入/);
});

test("AppSec Red-Team: rejects XSS URLs, blocks privilege escalation & outsider login, enforces GAS & atomic RPC", async () => {
  for (const evilUrl of ["javascript:alert(1)", "JAVASCRIPT:void(0)", "data:text/html,<script>alert(1)</script>", "vbscript:msgbox(1)", "   ", "relative/path"]) {
    assert.equal(isSafeHttpUrl(evilUrl), false);
    assert.throws(() => assertSafeHttpUrl(evilUrl, "測試"));
  }

  const storage = createMemoryStorage();
  const repo = new DemoRepository({ seed: SEED, storage });
  await repo.login({ email: ADMIN_EMAIL });
  const targetTask = (await repo.getDataset()).tasks[0];

  await assert.rejects(() => repo.createResource({ title: "XSS資源", url: "javascript:alert(document.cookie)" }), /http:\/\/ 或 https:\/\//);
  await assert.rejects(() => repo.createTask({ title: "XSS任務", drive_links: ["data:text/html,<h1>x</h1>"] }), /http:\/\/ 或 https:\/\//);
  await assert.rejects(() => repo.updateTask(targetTask.id, { drive_links: ["javascript:alert(2)"] }), /http:\/\/ 或 https:\/\//);
  await assert.rejects(() => repo.addTaskComment(targetTask.id, "測試連結", "javascript:evil()"), /http:\/\/ 或 https:\/\//);
  assert.throws(() => parsePublishBundle(JSON.stringify({ resources: [{ title: "Bad", url: "javascript:alert(1)" }] })), /http:\/\/ 或 https:\/\//);

  // Outsider & deactivated user login blocked
  await assert.rejects(() => repo.login({ email: "hacker@evil.com" }), /白名單/);
  await repo.updateWhitelistEntry(MEMBER_EMAIL, { is_active: false });
  await assert.rejects(() => repo.login({ email: MEMBER_EMAIL }), /停用|白名單/);
  await repo.login({ email: ADMIN_EMAIL });
  await repo.updateWhitelistEntry(MEMBER_EMAIL, { is_active: true });

  // Non-admin member cannot escalate privileges or perform restricted actions
  await repo.login({ email: MEMBER_EMAIL });
  await assert.rejects(() => repo.addWhitelistEntry({ email: "rogue@gms.ndhu.edu.tw", display_name: "X", nickname: "X", default_role: "admin", responsibility: "", is_active: true }), /權限不足/);
  await assert.rejects(() => repo.updateProjectSettings({ title: "竄改標題" }), /權限不足/);
  await assert.rejects(() => repo.deleteTask(targetTask.id), /權限不足/);
  await assert.rejects(() => repo.submitAdvisorReview("phases", "phase-2", "approved", "自審"), /權限不足/);
  await assert.rejects(() => repo.restoreArchivedItem("tasks", targetTask.id), /權限不足/);

  // Advisor can review but cannot destroy tasks or admin settings
  await repo.login({ email: ADVISOR_EMAIL });
  await repo.submitAdvisorReview("phases", "phase-2", "approved", "老師核可");
  await assert.rejects(() => repo.deleteTask(targetTask.id), /權限不足/);
  await assert.rejects(() => repo.updateProjectSettings({ title: "非管理員" }), /權限不足/);

  // Soft delete preserves row in backing storage
  await repo.login({ email: ADMIN_EMAIL });
  await repo.deleteTask(targetTask.id);
  const rawStored = JSON.parse(storage.getItem("jph_demo_data_v1"));
  assert.equal(Boolean(rawStored.tasks.find((x) => x.id === targetTask.id)?.archived_at), true);

  // SupabaseRepository calls atomic RPC for bundle & rejects XSS comment/resource URLs
  const rpcCalls = [];
  const mockSupa = {
    auth: { getSession: async () => ({ data: { session: { user: { email: ADMIN_EMAIL } } }, error: null }) },
    rpc: async (fn, args) => { rpcCalls.push({ fn, args }); return { data: { bundle_title: "RPC OK", tasks: 1, announcements: 0, meeting_notes: 0, phase_updates: 0, discussions: 0, resources: 0, schedule_events: 0 }, error: null }; },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { email: ADMIN_EMAIL, display_name: "王小明", is_active: true }, error: null }) }) }) }),
  };
  const liveRepo = new SupabaseRepository({ url: "https://example.supabase.co", anonKey: "anon", seed: SEED, client: mockSupa });
  await liveRepo.importPublishBundle(parsePublishBundle(JSON.stringify({ bundle_title: "Atomic Test", tasks: [{ title: "RPC Task" }] })));
  assert.equal(rpcCalls.some((c) => c.fn === "import_publish_bundle"), true);
  await assert.rejects(() => liveRepo.createResource({ title: "XSS", url: "javascript:alert(1)" }), /http:\/\/ 或 https:\/\//);
  await assert.rejects(() => liveRepo.addTaskComment("t1", "hi", "javascript:alert(1)"), /http:\/\/ 或 https:\/\//);

  // Verify GAS DriveBridge size cap and filename sanitization exist
  const gasCode = fs.readFileSync(path.join(ROOT, "gas/DriveBridge.gs"), "utf-8");
  assert.match(gasCode, /MAX_UPLOAD_BYTES\s*=\s*15\s*\*\s*1024\s*\*\s*1024/);
  assert.match(gasCode, /sanitizeFileName/);
});
