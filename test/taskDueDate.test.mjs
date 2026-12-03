/**
 * @file Unit tests for inline task due-date patch building, permissions, and UI wiring.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildInitialDemoDataset } from "../web/src/adapters/seedBuilder.ts";
import { applyUpdateTask } from "../web/src/adapters/demoTaskActions.ts";
import { buildTaskDueDatePatch } from "../web/src/domain/taskLabels.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const seed = JSON.parse(fs.readFileSync(path.join(ROOT, "seed/project-seed.json"), "utf-8"));

test("buildTaskDueDatePatch validates YYYY-MM-DD, clears empty input to null, and skips unchanged dates", () => {
  const ds = buildInitialDemoDataset(seed);
  const task = { ...ds.tasks[0], due_date: "2026-12-07" };

  assert.deepEqual(buildTaskDueDatePatch(task, "2026-12-15"), {
    due_date: "2026-12-15",
    expected_updated_at: task.updated_at,
  });
  assert.deepEqual(buildTaskDueDatePatch(task, ""), {
    due_date: null,
    expected_updated_at: task.updated_at,
  });
  assert.equal(buildTaskDueDatePatch(task, "2026-12-07"), null);
  assert.equal(buildTaskDueDatePatch(task, "2026-12"), null);
});

test("applyUpdateTask updates and clears task due_date with optimistic lock and blocks advisor", () => {
  const ds = buildInitialDemoDataset(seed);
  const admin = ds.member_profiles.find((m) => m.role === "admin");
  const advisor = ds.member_profiles.find((m) => m.role === "advisor");
  const task = ds.tasks[0];

  const patch1 = buildTaskDueDatePatch(task, "2026-12-20");
  assert.ok(patch1);
  const updated = applyUpdateTask(ds, admin, task.id, patch1);
  assert.equal(updated.task.due_date, "2026-12-20");

  const patch2 = buildTaskDueDatePatch(updated.task, "");
  assert.ok(patch2);
  const cleared = applyUpdateTask(updated.next, admin, task.id, patch2);
  assert.equal(cleared.task.due_date, null);

  assert.throws(() => {
    applyUpdateTask(cleared.next, advisor, task.id, { due_date: "2026-12-30" });
  }, /權限不足/);
});

test("TaskKanban, TaskTable, TaskInspector, and TasksView expose inline due-date editing and auto-expand inspector", () => {
  const kanbanSrc = fs.readFileSync(path.join(ROOT, "web/src/ui/views/tasks/TaskKanban.tsx"), "utf-8");
  const tableSrc = fs.readFileSync(path.join(ROOT, "web/src/ui/views/tasks/TaskTable.tsx"), "utf-8");
  const inspectorSrc = fs.readFileSync(path.join(ROOT, "web/src/ui/views/tasks/TaskInspector.tsx"), "utf-8");
  const viewSrc = fs.readFileSync(path.join(ROOT, "web/src/ui/views/tasks/TasksView.tsx"), "utf-8");

  assert.match(kanbanSrc, /InlineDueDate/);
  assert.match(tableSrc, /InlineDueDate/);
  assert.match(inspectorSrc, /InlineDueDate/);
  assert.match(viewSrc, /setInspectorCollapsed\(false\)/);
});
