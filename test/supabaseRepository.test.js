/**
 * @file Offline unit tests for SupabaseRepository using an injected mock SupabaseClient.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SupabaseRepository } from "../web/src/adapters/supabaseRepository.ts";
import { unwrapSupabase } from "../web/src/adapters/supabaseLoader.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEED = JSON.parse(fs.readFileSync(path.join(ROOT, "seed/project-seed.json"), "utf-8"));

function createQueryChain(resolvedValue) {
  const chain = {
    select: () => chain,
    insert: () => chain,
    update: () => chain,
    upsert: () => chain,
    delete: () => chain,
    eq: () => chain,
    is: () => chain,
    order: () => chain,
    limit: () => chain,
    maybeSingle: async () => resolvedValue,
    single: async () => resolvedValue,
    then: (onFulfilled, onRejected) => Promise.resolve(resolvedValue).then(onFulfilled, onRejected),
  };
  return chain;
}

function createMockSupabase(handlers = {}) {
  const calls = [];
  const client = {
    auth: {
      getSession: async () => handlers.getSession ?? { data: { session: null }, error: null },
      signInWithOtp: async (args) => {
        calls.push({ op: "signInWithOtp", args });
        return handlers.signInWithOtp ?? { data: {}, error: null };
      },
      signInWithPassword: async (args) => {
        calls.push({ op: "signInWithPassword", args });
        return handlers.signInWithPassword ?? { data: {}, error: null };
      },
      signOut: async () => {
        calls.push({ op: "signOut" });
        return { error: null };
      },
    },
    functions: {
      invoke: async (name, opts) => {
        calls.push({ op: "invoke", name, opts });
        return handlers.invoke ?? { data: { ok: true, count: 1 }, error: null };
      },
    },
    from: (table) => {
      const custom = handlers.from?.(table, calls);
      if (custom) return custom;
      return createQueryChain({ data: [], error: null });
    },
  };
  return { client, calls };
}

test("SupabaseRepository.getSession returns null for inactive or missing profile", async () => {
  const { client } = createMockSupabase({
    getSession: { data: { session: { user: { email: "s002@example.edu" } } }, error: null },
    from: () => createQueryChain({ data: { email: "s002@example.edu", is_active: false }, error: null }),
  });
  const repo = new SupabaseRepository({ url: "https://example.supabase.co", anonKey: "anon", seed: SEED, client });
  assert.equal(await repo.getSession(), null);
});

test("SupabaseRepository.login supports Magic Link OTP and rejects non-whitelisted password login", async () => {
  const prevWin = globalThis.window;
  globalThis.window = { location: { href: "https://example.github.io/hub" } };
  try {
    const { client, calls } = createMockSupabase({
      getSession: { data: { session: { user: { email: "outsider@gmail.com" } } }, error: null },
      from: () => createQueryChain({ data: null, error: null }),
    });
    const repo = new SupabaseRepository({ url: "https://example.supabase.co", anonKey: "anon", seed: SEED, client });

    await assert.rejects(() => repo.login({ email: "advisor@gms.ndhu.edu.tw", method: "magic_link" }), /已寄送免密碼登入連結/);
    assert.equal(calls.some((c) => c.op === "signInWithOtp" && c.args.email === "advisor@gms.ndhu.edu.tw"), true);

    await assert.rejects(() => repo.login({ email: "outsider@gmail.com", password: "pw", method: "password" }), /白名單/);
    assert.equal(calls.some((c) => c.op === "signOut"), true);
  } finally {
    globalThis.window = prevWin;
  }
});

test("SupabaseRepository.getDataset assembles parallel tables, phase checklists, and user preferences", async () => {
  const { client } = createMockSupabase({
    from: (table) => {
      if (table === "phases") return createQueryChain({ data: [{ id: "p1", order_index: 1, title: "Phase 1", start_date: "2026-09-01", end_date: "2026-10-31", deliverables: [], blocked: false, blocked_reason: "" }], error: null });
      if (table === "phase_checklists") return createQueryChain({ data: [{ id: "c1", phase_id: "p1", title: "Task A", owner_email: "a@b.c", completed: true, completed_by: "王小明", completed_at: "2026-10-20" }], error: null });
      if (table === "user_preferences") return createQueryChain({ data: [{ email: "s001@example.edu", preferences: { palette: "indigo", mode: "dark", style: "editorial", glass: true, dock_expanded: true, side_pct: 40 } }], error: null });
      if (table === "project_settings" || table === "email_automation_settings" || table === "report_automation_settings") {
        return createQueryChain({ data: null, error: null });
      }
      return createQueryChain({ data: [], error: null });
    },
  });
  const repo = new SupabaseRepository({ url: "https://example.supabase.co", anonKey: "anon", seed: SEED, client });
  const ds = await repo.getDataset();
  assert.equal(ds.phases.length, 1);
  assert.equal(ds.phases[0].checklist.length, 1);
  assert.equal(ds.user_preferences["s001@example.edu"].palette, "indigo");
});

test("SupabaseRepository.createTask invokes send-notification, togglePhaseChecklistItem stamps actor, and resetDemoDataset protects live DB", async () => {
  const { client, calls } = createMockSupabase({
    getSession: { data: { session: { user: { email: "s001@example.edu" } } }, error: null },
    from: (table, callLog) => {
      const chain = {
        select: () => chain,
        insert: (row) => { callLog.push({ op: "insert", table, row }); return chain; },
        update: (patch) => { callLog.push({ op: "update", table, patch }); return chain; },
        eq: () => chain,
        maybeSingle: async () => table === "member_profiles"
          ? { data: { email: "s001@example.edu", display_name: "王小明", nickname: "小明", role: "admin", is_active: true, permissions: {} }, error: null }
          : { data: null, error: null },
        single: async () => table === "phase_checklists"
          ? { data: { id: "p2-1", completed: false }, error: null }
          : { data: { id: "t-live-1", title: "Live Task", assignees: ["s002@example.edu"] }, error: null },
        then: (res, rej) => Promise.resolve({ data: [], error: null }).then(res, rej),
      };
      return chain;
    },
  });
  const repo = new SupabaseRepository({ url: "https://example.supabase.co", anonKey: "anon", seed: SEED, client });
  const created = await repo.createTask({ title: "Live Task", assignees: ["s002@example.edu"] });
  assert.equal(created.id, "t-live-1");
  assert.equal(calls.some((c) => c.op === "invoke" && c.name === "send-notification"), true);

  await repo.togglePhaseChecklistItem("phase-2", "p2-1");
  const updateCall = calls.find((c) => c.op === "update" && c.table === "phase_checklists");
  assert.equal(updateCall.patch.completed, true);
  assert.equal(updateCall.patch.completed_by, "王小明");
  assert.ok(updateCall.patch.completed_at);

  await repo.togglePhaseEarlyStart("phase-3", true);
  const phaseUpdate = calls.find((c) => c.op === "update" && c.table === "phases");
  assert.equal(phaseUpdate.patch.started_early, true);
  assert.equal(phaseUpdate.patch.started_by, "王小明");
  assert.ok(phaseUpdate.patch.started_at);

  await assert.rejects(() => repo.resetDemoDataset(), /Live Mode/);
  assert.throws(() => unwrapSupabase("test_err", { data: null, error: { message: "RLS denied" } }), /RLS denied/);
});

test("SupabaseRepository archives via UPDATE archived_at instead of hard DELETE and syncs event feedback", async () => {
  const { client, calls } = createMockSupabase({
    getSession: { data: { session: { user: { email: "s001@example.edu" } } }, error: null },
    from: (table, callLog) => {
      const chain = {
        select: () => chain,
        insert: (row) => { callLog.push({ op: "insert", table, row }); return chain; },
        update: (patch) => { callLog.push({ op: "update", table, patch }); return chain; },
        delete: () => { callLog.push({ op: "delete", table }); return chain; },
        eq: () => chain,
        is: () => chain,
        maybeSingle: async () => ({
          data: { email: "s001@example.edu", display_name: "王小明", nickname: "小明", role: "admin", is_active: true, permissions: {} },
          error: null,
        }),
        single: async () => ({
          data: table === "discussions" ? { id: "disc-phase-3", status: "open", phase_id: "phase-3" } : {},
          error: null,
        }),
        then: (res, rej) => Promise.resolve({ data: [], error: null }).then(res, rej),
      };
      return chain;
    },
  });
  const repo = new SupabaseRepository({ url: "https://example.supabase.co", anonKey: "anon", seed: SEED, client });
  await repo.deleteTask("task-1");
  await repo.deleteAnnouncement("ann-1");
  await repo.deleteResource("res-1");
  assert.equal(calls.some((c) => c.op === "delete"), false, "soft-delete must never execute SQL DELETE");
  assert.equal(calls.some((c) => c.op === "update" && c.table === "tasks" && Boolean(c.patch.archived_at)), true);
  assert.equal(calls.some((c) => c.op === "update" && c.table === "announcements" && c.patch.is_pinned === false && Boolean(c.patch.archived_at)), true);
  assert.equal(calls.some((c) => c.op === "update" && c.table === "resources" && Boolean(c.patch.archived_at)), true);

  await repo.updateEventFeedback("evt-1", "老師回饋雙向同步");
  assert.equal(calls.some((c) => c.op === "update" && c.table === "schedule_events" && c.patch.feedback === "老師回饋雙向同步"), true);
  assert.equal(calls.some((c) => c.op === "update" && c.table === "meeting_notes" && c.patch.advisor_feedback === "老師回饋雙向同步"), true);

  await repo.createDiscussion("階段三討論", ["確認提示詞"], "phase-3");
  assert.equal(calls.some((c) => c.op === "insert" && c.table === "discussions" && c.row.phase_id === "phase-3"), true);
  await repo.toggleDiscussionStatus("disc-phase-3");
  const discStatusCall = calls.find((c) => c.op === "update" && c.table === "discussions" && c.patch.status === "resolved");
  assert.equal(discStatusCall.patch.resolved_by, "王小明");
  assert.ok(discStatusCall.patch.resolved_at);

  await repo.restoreArchivedItem("tasks", "task-1");
  assert.equal(calls.some((c) => c.op === "update" && c.table === "tasks" && c.patch.archived_at === null && c.patch.archived_by === null), true);

  await repo.acknowledgeItem("announcements", "ann-1");
  assert.equal(calls.some((c) => c.op === "update" && c.table === "announcements" && Array.isArray(c.patch.acknowledged_by)), true);

  await repo.submitAdvisorReview("phases", "phase-2", "approved", "通過");
  assert.equal(calls.some((c) => c.op === "update" && c.table === "phases" && c.patch.advisor_review_status === "approved"), true);
});
