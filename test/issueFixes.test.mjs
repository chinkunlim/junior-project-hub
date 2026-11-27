/**
 * @file Regression tests for ISSUE-001 (optimistic lock, RPC, shared client) and ISSUE-002 (single-table sync).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createSupabasePresenceController } from "../web/src/adapters/presenceAdapter.ts";
import { supabaseAcknowledgeItem, supabaseSubmitAdvisorReview } from "../web/src/adapters/supabaseCollabHelpers.ts";
import { fetchSingleSupabaseTable } from "../web/src/adapters/supabaseLoader.ts";
import { SupabaseRepository } from "../web/src/adapters/supabaseRepository.ts";
import { buildInitialDemoDataset } from "../web/src/adapters/seedBuilder.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEED = JSON.parse(fs.readFileSync(path.join(ROOT, "seed/project-seed.json"), "utf-8"));

/**
 * Create a mock Supabase client tracking eq filters, RPC calls, and realtime channels.
 * @param options Handlers for row data and RPC errors.
 * @returns Mock client and recorded call logs.
 */
function createTrackingClient(options = {}) {
  const calls = [];
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { email: "s001@example.edu" } } }, error: null }) },
    rpc: async (fn, args) => {
      calls.push({ op: "rpc", fn, args });
      return options.rpcResult ?? { data: null, error: null };
    },
    channel: (name) => {
      const ch = { on: () => ch, subscribe: () => ch, track: async () => ({}), untrack: async () => ({}), presenceState: () => ({}) };
      calls.push({ op: "channel", name });
      return ch;
    },
    removeChannel: async () => ({}),
    from: (table) => {
      const eqFilters = [];
      const chain = {
        select: () => chain,
        update: (patch) => { calls.push({ op: "update", table, patch }); return chain; },
        eq: (col, val) => { eqFilters.push([col, val]); calls.push({ op: "eq", table, col, val }); return chain; },
        order: () => chain,
        maybeSingle: async () => ({ data: { email: "s001@example.edu", display_name: "王小明", is_active: true }, error: null }),
        then: (res, rej) => Promise.resolve(options.onQuery?.(table, eqFilters) ?? { data: [], error: null }).then(res, rej),
      };
      return chain;
    },
  };
  return { client, calls };
}

test("ISSUE-001: SupabaseRepository.updateTask enforces expected_updated_at and throws on 0-row conflict", async () => {
  const { client: okClient, calls: okCalls } = createTrackingClient({
    onQuery: (table) => table === "tasks" ? { data: [{ id: "t1", title: "OK", status: "done", phase_id: null }], error: null } : { data: [], error: null },
  });
  const repoOk = new SupabaseRepository({ url: "https://example.supabase.co", anonKey: "anon", seed: SEED, client: okClient });
  const updated = await repoOk.updateTask("t1", { status: "done", expected_updated_at: "2026-11-27T10:00:00Z" });
  assert.equal(updated.id, "t1");
  assert.equal(okCalls.some((c) => c.op === "eq" && c.col === "updated_at" && c.val === "2026-11-27T10:00:00Z"), true);
  assert.equal(repoOk.getClient(), okClient);

  const { client: staleClient } = createTrackingClient({ onQuery: () => ({ data: [], error: null }) });
  const repoStale = new SupabaseRepository({ url: "https://example.supabase.co", anonKey: "anon", seed: SEED, client: staleClient });
  await assert.rejects(() => repoStale.updateTask("t1", { status: "done", expected_updated_at: "stale-ts" }), /樂觀鎖衝突/);
});

test("ISSUE-001: acknowledgeItem and submitAdvisorReview call SECURITY DEFINER RPCs and presence reuses shared client", async () => {
  const { client, calls } = createTrackingClient();
  await supabaseAcknowledgeItem(client, "announcements", "ann-1", "member@gms.ndhu.edu.tw");
  await supabaseSubmitAdvisorReview(client, "phases", "phase-2", "approved", "進度良好");
  assert.equal(calls.some((c) => c.op === "rpc" && c.fn === "acknowledge_item" && c.args.p_id === "ann-1"), true);
  assert.equal(calls.some((c) => c.op === "rpc" && c.fn === "submit_advisor_review" && c.args.p_status === "approved"), true);

  const ctrl = createSupabasePresenceController({ url: "https://example.supabase.co", anonKey: "anon", sessionId: "tab-1", client });
  const unsub = ctrl.subscribe(() => {});
  assert.equal(calls.some((c) => c.op === "channel" && c.name === "jph-online-presence"), true);
  unsub();
});

test("ISSUE-002: fetchSingleSupabaseTable refreshes only changed table without re-fetching all 19 tables", async () => {
  const baseline = buildInitialDemoDataset(SEED);
  const queriedTables = [];
  const mockClient = {
    from: (table) => {
      queriedTables.push(table);
      const chain = {
        select: () => chain,
        order: () => chain,
        limit: () => chain,
        then: (res, rej) => Promise.resolve({ data: table === "announcements" ? [{ ...baseline.announcements[0], title: "增量更新公告" }] : [], error: null }).then(res, rej),
      };
      return chain;
    },
  };
  const next = await fetchSingleSupabaseTable(mockClient, "announcements", baseline, baseline);
  assert.deepEqual(queriedTables.slice().sort(), ["announcements", "audit_logs"]);
  assert.equal(next.announcements[0].title, "增量更新公告");
  assert.equal(next.tasks.length, baseline.tasks.length);
});
