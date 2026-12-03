/**
 * @file Unit tests for member self-claim task permissions in applyUpdateTask.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildInitialDemoDataset } from "../web/src/adapters/seedBuilder.ts";
import { applyUpdateTask } from "../web/src/adapters/demoTaskActions.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const seed = JSON.parse(fs.readFileSync(path.join(ROOT, "seed/project-seed.json"), "utf-8"));

test("applyUpdateTask allows a member without tasks.assign to self-claim an unassigned task, while blocking assigning others", () => {
  const ds = buildInitialDemoDataset(seed);
  const unassignedTask = { ...ds.tasks[0], id: "task-unassigned", assignees: [], created_by: "s001@example.edu" };
  const dataset = { ...ds, tasks: [unassignedTask, ...ds.tasks] };

  const restrictedMember = {
    ...ds.member_profiles.find((m) => m.email === "s002@example.edu"),
    permissions: {
      ...ds.member_profiles.find((m) => m.email === "s002@example.edu").permissions,
      "tasks.edit_own": true,
      "tasks.edit_any": false,
      "tasks.assign": false,
    },
  };

  const claimed = applyUpdateTask(dataset, restrictedMember, "task-unassigned", {
    assignees: ["s002@example.edu"],
    expected_updated_at: unassignedTask.updated_at,
  });
  assert.deepEqual(claimed.task.assignees, ["s002@example.edu"]);

  assert.throws(() => {
    applyUpdateTask(dataset, restrictedMember, "task-unassigned", {
      assignees: ["s003@example.edu"],
    });
  }, /權限不足/);
});
