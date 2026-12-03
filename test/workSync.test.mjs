/**
 * @file Unit tests for bidirectional Task <-> Phase Checklist sync and deduplicated Meeting/Discussion task linking.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildInitialDemoDataset } from "../web/src/adapters/seedBuilder.ts";
import { applyTogglePhaseItem } from "../web/src/adapters/demoPhaseActions.ts";
import { applyUpdateTask } from "../web/src/adapters/demoTaskActions.ts";
import { DemoRepository } from "../web/src/adapters/demoRepository.ts";
import {
  findMatchingTask,
  normalizeWorkTitle,
  resolveDiscussionItemTask,
  resolveMeetingActionTask,
  resolvePhaseChecklistTask,
} from "../web/src/domain/workSync.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const seed = JSON.parse(fs.readFileSync(path.join(ROOT, "seed/project-seed.json"), "utf-8"));

/**
 * Create an isolated in-memory StorageLike instance for unit tests.
 * @returns StorageLike double.
 */
function createMemoryStorage() {
  const mem = new Map();
  return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
}

test("normalizeWorkTitle and findMatchingTask match normalized titles and ignore archived tasks", () => {
  assert.equal(normalizeWorkTitle("  01. 完成 IRB 送審資料  "), "完成 irb 送審資料");
  const ds = buildInitialDemoDataset(seed);
  const phaseId = ds.phases[0].id;
  const activeTask = { ...ds.tasks[0], id: "t-act", title: "完成 IRB 送審資料", phase_id: phaseId, archived_at: null };
  const archivedTask = { ...ds.tasks[0], id: "t-arch", title: "已封存項目", phase_id: phaseId, archived_at: "2026-12-01T00:00:00Z" };

  assert.equal(findMatchingTask([archivedTask, activeTask], "完成 IRB 送審資料", phaseId)?.id, "t-act");
  assert.equal(findMatchingTask([archivedTask, activeTask], "已封存項目", phaseId), undefined);
});

test("Task <-> Phase Checklist syncs bidirectionally in Demo dataset", () => {
  const ds = buildInitialDemoDataset(seed);
  const admin = ds.member_profiles.find((m) => m.role === "admin");
  const targetPhase = ds.phases[1];
  const checkItem = targetPhase.checklist[0];
  const linkedTask = {
    ...ds.tasks[0],
    id: "task-sync-1",
    title: checkItem.title,
    phase_id: targetPhase.id,
    status: "todo",
    archived_at: null,
  };
  const dsWithLink = { ...ds, tasks: [linkedTask, ...ds.tasks] };

  // 1. Completing the task automatically checks the matching phase checklist item
  const afterTaskDone = applyUpdateTask(dsWithLink, admin, "task-sync-1", {
    status: "done",
    expected_updated_at: linkedTask.updated_at,
  });
  const syncedItem1 = afterTaskDone.next.phases
    .find((p) => p.id === targetPhase.id)
    .checklist.find((c) => c.id === checkItem.id);
  assert.equal(syncedItem1.completed, true);

  // 2. Unchecking the phase checklist item automatically reopens the matching task
  const afterUncheck = applyTogglePhaseItem(afterTaskDone.next, admin, targetPhase.id, checkItem.id);
  const syncedTask = afterUncheck.tasks.find((t) => t.id === "task-sync-1");
  assert.equal(syncedTask.status, "todo");

  // 3. Checking the phase checklist item automatically marks the matching task done
  const afterCheck = applyTogglePhaseItem(afterUncheck, admin, targetPhase.id, checkItem.id);
  assert.equal(afterCheck.tasks.find((t) => t.id === "task-sync-1").status, "done");
});

test("resolveMeetingActionTask and DemoRepository.convertActionItemToTask link existing tasks instead of duplicating", async () => {
  const repo = new DemoRepository({ seed, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });
  const ds = await repo.getDataset();
  const existingTask = ds.tasks.find((t) => !t.archived_at);

  const note = await repo.createMeetingNote({
    meeting_type: "team",
    title: "連動測試會議",
    meeting_date: "2026-12-04",
    attendees: ["王小明"],
    summary: "測試待辦不重複建立任務",
    advisor_feedback: "",
    action_items: [
      { id: "act-dup-1", title: existingTask.title, assignee_email: "", due_date: null },
    ],
  });

  // Domain resolver finds the existing task even before clicking convert
  const resolved = resolveMeetingActionTask(note.action_items[0], ds.tasks);
  assert.equal(resolved?.id, existingTask.id);

  // Calling convertActionItemToTask links to existingTask rather than creating a duplicate
  const countBefore = (await repo.getDataset()).tasks.length;
  const converted = await repo.convertActionItemToTask(note.id, "act-dup-1");
  const dsAfter = await repo.getDataset();
  assert.equal(converted.id, existingTask.id);
  assert.equal(dsAfter.tasks.length, countBefore);
  const updatedNote = dsAfter.meeting_notes.find((m) => m.id === note.id);
  assert.equal(updatedNote.action_items[0].converted_task_id, existingTask.id);
});

test("resolveDiscussionItemTask and resolvePhaseChecklistTask find matching tasks", () => {
  const ds = buildInitialDemoDataset(seed);
  const task = { ...ds.tasks[0], id: "t-disc-1", title: "確認問卷授權信", phase_id: "phase-2", archived_at: null };
  assert.equal(resolveDiscussionItemTask("確認問卷授權信", [], [task])?.id, "t-disc-1");
  assert.equal(resolvePhaseChecklistTask("phase-2", "確認問卷授權信", [task])?.id, "t-disc-1");
});

test("DemoRepository.reconcileWorkLinks links unlinked meeting/discussion items and syncs phase checklists", async () => {
  const repo = new DemoRepository({ seed, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });
  const ds = await repo.getDataset();
  const phase = ds.phases[1];
  const checkItem = phase.checklist[0];

  const createdTask = await repo.createTask({
    title: checkItem.title,
    phase_id: phase.id,
    status: "done",
  });
  await repo.createMeetingNote({
    meeting_type: "team",
    title: "補齊連動會議",
    meeting_date: "2026-12-04",
    attendees: ["王小明"],
    summary: "測試批次補齊連動",
    advisor_feedback: "",
    action_items: [{ id: "act-rec-1", title: createdTask.title, assignee_email: "", due_date: null }],
  });
  await repo.createDiscussion("補齊連動討論", [createdTask.title], phase.id);

  const res = await repo.reconcileWorkLinks();
  assert.equal(res.meetings >= 1, true);
  assert.equal(res.discussions >= 1, true);
  assert.equal(res.checklists, 0);

  const after = await repo.getDataset();
  assert.equal(after.meeting_notes.find((m) => m.title === "補齊連動會議").action_items[0].converted_task_id, createdTask.id);
  assert.equal(after.discussions.find((d) => d.title === "補齊連動討論").converted_task_ids.includes(createdTask.id), true);
  assert.equal(after.phases.find((p) => p.id === phase.id).checklist.find((c) => c.id === checkItem.id).completed, true);
});

test("findMatchingTask matches meeting action items with MM/DD prefix and verb/suffix differences", () => {
  const ds = buildInitialDemoDataset(seed);
  const base = ds.tasks[0];
  const tasks = [
    { ...base, id: "t-sync", title: "跨章節內部整合校對（12/08 寄出前最終確認）", due_date: "2026-12-07", archived_at: null },
    { ...base, id: "t-ch1", title: "撰寫第一章（Introduction）：成年初顯期與文化差異", due_date: "2026-12-08", archived_at: null },
    { ...base, id: "t-ch3", title: "撰寫第三章（研究方法）：雙組實驗設計與 IRB 原則", due_date: "2026-12-08", archived_at: null },
    { ...base, id: "t-ch5", title: "撰寫第五章（研究工具）：問卷選用理由與授權確認", due_date: "2026-12-08", archived_at: null },
  ];

  assert.equal(findMatchingTask(tasks, "12/07 跨章節內部整合校對")?.id, "t-sync");
  assert.equal(findMatchingTask(tasks, "12/08 繳交第一章（Introduction）")?.id, "t-ch1");
  assert.equal(findMatchingTask(tasks, "12/08 繳交第三章（研究方法）")?.id, "t-ch3");
  assert.equal(findMatchingTask(tasks, "12/08 繳交第五章（研究工具）")?.id, "t-ch5");

  const updated = applyUpdateTask({ ...ds, tasks }, ds.member_profiles[0], "t-ch1", {
    due_date: "2026-12-06",
    expected_updated_at: base.updated_at,
  });
  assert.equal(updated.task.due_date, "2026-12-06");
});
