/**
 * @file Offline tests for Live Mode realtime sync: row-level payload merge, changed-collection patching,
 * and the migration that publishes collaboration tables to Supabase Realtime.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { applyRealtimeChange, canMergeRealtimeChange, pickChangedCollections, REALTIME_TABLES } from "../web/src/adapters/realtimeMerge.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Build a minimal dataset containing only the collections under test.
 * @param {object} overrides Collections to set.
 * @returns {object} Dataset-like object.
 */
function makeDataset(overrides = {}) {
  return {
    tasks: [], task_comments: [], discussions: [], announcements: [], schedule_events: [],
    meeting_notes: [], resources: [], resource_annotations: [], audit_logs: [], phases: [],
    ...overrides,
  };
}

test("applyRealtimeChange inserts a new task in created_at desc order", () => {
  const ds = makeDataset({ tasks: [{ id: "t2", created_at: "2026-12-02" }, { id: "t1", created_at: "2026-11-30" }] });
  const next = applyRealtimeChange(ds, { table: "tasks", eventType: "INSERT", new: { id: "t3", created_at: "2026-12-01" }, old: {} });
  assert.deepEqual(next.tasks.map((t) => t.id), ["t2", "t3", "t1"]);
  assert.equal(next.discussions, ds.discussions, "untouched collections keep identity");
});

test("applyRealtimeChange replaces an updated row in place and re-sorts", () => {
  const ds = makeDataset({ schedule_events: [{ id: "e1", start_at: "2026-12-01", title: "a" }, { id: "e2", start_at: "2026-12-05", title: "b" }] });
  const next = applyRealtimeChange(ds, { table: "schedule_events", eventType: "UPDATE", new: { id: "e1", start_at: "2026-12-09", title: "a2" }, old: { id: "e1" } });
  assert.deepEqual(next.schedule_events.map((e) => `${e.id}:${e.title}`), ["e2:b", "e1:a2"]);
});

test("applyRealtimeChange removes a deleted row using only the old primary key", () => {
  const ds = makeDataset({ resource_annotations: [{ id: "a1", page_number: 1, created_at: "x" }, { id: "a2", page_number: 2, created_at: "y" }] });
  const next = applyRealtimeChange(ds, { table: "resource_annotations", eventType: "DELETE", new: {}, old: { id: "a1" } });
  assert.deepEqual(next.resource_annotations.map((a) => a.id), ["a2"]);
});

test("applyRealtimeChange orders annotations by page then created_at", () => {
  const ds = makeDataset({ resource_annotations: [{ id: "a1", page_number: 2, created_at: "2026-01-01" }] });
  const next = applyRealtimeChange(ds, { table: "resource_annotations", eventType: "INSERT", new: { id: "a0", page_number: 1, created_at: "2026-02-01" }, old: {} });
  assert.deepEqual(next.resource_annotations.map((a) => a.id), ["a0", "a1"]);
});

test("applyRealtimeChange prepends audit logs and caps them at 200", () => {
  const logs = Array.from({ length: 200 }, (_, i) => ({ id: `l${i}`, created_at: `2026-01-01T00:00:${String(59 - (i % 60)).padStart(2, "0")}Z` }));
  const ds = makeDataset({ audit_logs: logs });
  const next = applyRealtimeChange(ds, { table: "audit_logs", eventType: "INSERT", new: { id: "new", created_at: "2026-12-31T00:00:00Z" }, old: {} });
  assert.equal(next.audit_logs.length, 200);
  assert.equal(next.audit_logs[0].id, "new");
});

test("applyRealtimeChange returns null for phases so the caller refetches the assembled view", () => {
  const ds = makeDataset();
  assert.equal(applyRealtimeChange(ds, { table: "phases", eventType: "UPDATE", new: { id: "p1" }, old: { id: "p1" } }), null);
  assert.equal(applyRealtimeChange(ds, { table: "phase_checklists", eventType: "INSERT", new: { id: "c1" }, old: {} }), null);
});

test("applyRealtimeChange ignores a duplicate INSERT already present (own write echoed back)", () => {
  const ds = makeDataset({ discussions: [{ id: "d1", created_at: "2026-12-01", title: "x" }] });
  const next = applyRealtimeChange(ds, { table: "discussions", eventType: "INSERT", new: { id: "d1", created_at: "2026-12-01", title: "x" }, old: {} });
  assert.equal(next.discussions.length, 1);
});

test("canMergeRealtimeChange accepts row tables with a key and rejects phases or keyless payloads", () => {
  assert.equal(canMergeRealtimeChange({ table: "tasks", eventType: "UPDATE", new: { id: "t1" }, old: {} }), true);
  assert.equal(canMergeRealtimeChange({ table: "tasks", eventType: "DELETE", new: {}, old: {} }), false);
  assert.equal(canMergeRealtimeChange({ table: "phases", eventType: "UPDATE", new: { id: "p1" }, old: {} }), false);
});

test("pickChangedCollections keeps a concurrent patch made by another refresh", () => {
  const before = makeDataset();
  const fetchedTasks = { ...before, tasks: [{ id: "t1" }] };
  const latest = { ...before, discussions: [{ id: "d1" }] };
  const merged = { ...latest, ...pickChangedCollections(before, fetchedTasks) };
  assert.deepEqual(merged.tasks, [{ id: "t1" }]);
  assert.deepEqual(merged.discussions, [{ id: "d1" }], "the other refresh result must not be overwritten");
});

test("REALTIME_TABLES covers schedule, meetings, resources and annotations", () => {
  for (const t of ["tasks", "task_comments", "discussions", "announcements", "phases", "phase_checklists", "schedule_events", "meeting_notes", "resources", "resource_annotations", "audit_logs"]) {
    assert.ok(REALTIME_TABLES.includes(t), `${t} must be subscribed`);
  }
});

test("Supabase migration 012 idempotently publishes every realtime table", () => {
  const sql = fs.readFileSync(path.join(ROOT, "supabase/migrations/012_realtime_publication.sql"), "utf-8");
  assert.match(sql, /pg_publication_tables/i, "must check membership before ADD TABLE");
  assert.match(sql, /puballtables/i, "must skip when publication is FOR ALL TABLES");
  assert.doesNotMatch(sql, /DROP\s+(TABLE|PUBLICATION)/i);
  for (const t of REALTIME_TABLES) assert.match(sql, new RegExp(`'${t}'`), `${t} missing from migration`);
});
