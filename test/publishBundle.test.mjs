/**
 * @file Unit tests for AI multi-entity publish bundle parser, CLI publisher dry-run, TaskInspector basic fields update, and Gantt date edits.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { publishBundleFile } from "../scripts/publish_bundle.mjs";
import { DemoRepository } from "../web/src/adapters/demoRepository.ts";
import { AI_BUNDLE_SYSTEM_PROMPT, BUNDLE_TEMPLATES, buildBundleFromWizard } from "../web/src/domain/bundleTemplates.ts";
import { parsePublishBundle } from "../web/src/domain/publishBundle.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEED = JSON.parse(fs.readFileSync(path.join(ROOT, "seed/project-seed.json"), "utf-8"));

/**
 * Create an in-memory StorageLike double for isolated DemoRepository tests.
 * @returns StorageLike test instance.
 */
function createMemoryStorage() {
  const mem = new Map();
  return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
}

test("parsePublishBundle validates required fields and rejects malformed URLs or empty payloads", () => {
  const valid = parsePublishBundle(JSON.stringify({
    bundle_title: "第 12 週資料包",
    announcements: [{ title: "實驗公告", body: "記得交週報", is_pinned: true }],
    tasks: [{ title: "補完測試", priority: "high", due_date: "2026-12-03" }],
    resources: [{ title: "實驗數據表", url: "https://drive.google.com/file/d/abc/view" }],
  }));
  assert.equal(valid.announcements.length, 1);
  assert.equal(valid.tasks[0].priority, "high");
  assert.throws(() => parsePublishBundle("{bad-json"), /JSON 解析失敗/);
  assert.throws(() => parsePublishBundle(JSON.stringify({ bundle_title: "空包" })), /沒有任何可發佈項目/);
  assert.throws(() => parsePublishBundle(JSON.stringify({ resources: [{ title: "壞連結", url: "ftp://bad" }] })), /URL 格式不合法/);
});

test("DemoRepository.importPublishBundle, updatePhaseDates, and full task basic fields edit", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });

  const bundle = parsePublishBundle(JSON.stringify({
    bundle_title: "AI 整理發佈測試包",
    announcements: [{ title: "批次發佈公告", body: "全部同期上線" }],
    meeting_notes: [{ title: "週會整理", meeting_date: "2026-11-27", summary: "定稿 API" }],
    tasks: [{ title: "檢查 Drive 附件", due_date: "2026-12-05" }],
    discussions: [{ title: "視覺優化議題", items: ["精簡 Topbar"] }],
    resources: [{ title: "規格檔", url: "https://docs.google.com/document/d/123/edit" }],
  }));
  const res = await repo.importPublishBundle(bundle);
  assert.equal(res.tasks, 1);
  assert.equal(res.announcements, 1);

  const dsAfterBundle = await repo.getDataset();
  assert.equal(dsAfterBundle.announcements.some((a) => a.title === "批次發佈公告"), true);
  assert.equal(dsAfterBundle.tasks.some((t) => t.title === "檢查 Drive 附件"), true);

  const targetTask = dsAfterBundle.tasks.find((t) => t.title === "檢查 Drive 附件");
  const updatedTask = await repo.updateTask(targetTask.id, {
    title: "檢查 Drive 附件 (已更正)",
    description: "補上完整說明",
    due_date: "2026-12-08",
    drive_links: ["https://drive.google.com/file/d/xyz/view"],
    expected_updated_at: targetTask.updated_at,
  });
  assert.equal(updatedTask.title, "檢查 Drive 附件 (已更正)");
  assert.equal(updatedTask.due_date, "2026-12-08");
  assert.equal(updatedTask.drive_links.length, 1);

  await repo.updatePhaseDates(dsAfterBundle.phases[0].id, "2026-09-02", "2026-10-30");
  await assert.rejects(() => repo.updatePhaseDates(dsAfterBundle.phases[0].id, "2026-11-01", "2026-10-01"), /開始日不得晚於結束日/);
});

test("scripts/publish_bundle.mjs dry-run archives meeting notes cleanly without hitting network", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jph-bundle-"));
  const inputPath = path.join(tmpDir, "bundle.json");
  fs.writeFileSync(inputPath, JSON.stringify({
    bundle_title: "CLI Dry Run",
    meeting_notes: [{ title: "Design Sync", meeting_date: "2026-11-27", summary: "Approved spec" }],
    tasks: [{ title: "Smoke test" }],
  }));
  const out = await publishBundleFile({ inputPath, outDir: tmpDir, dryRun: true });
  assert.equal(out.archivedFiles.length, 1);
  assert.equal(fs.existsSync(out.archivedFiles[0]), true);
  assert.equal(out.syncResult.synced, false);
});

test("BUNDLE_TEMPLATES and buildBundleFromWizard produce valid parseable PublishBundle payloads", () => {
  assert.equal(BUNDLE_TEMPLATES.length, 4);
  assert.match(AI_BUNDLE_SYSTEM_PROMPT, /bundle_title/);
  for (const tpl of BUNDLE_TEMPLATES) {
    const parsed = parsePublishBundle(tpl.jsonText);
    assert.ok(parsed.bundle_title);
  }
  const wizardJson = buildBundleFromWizard({
    bundleTitle: "第 13 週表單整理包",
    announcementTitle: "海報版型確認",
    announcementBody: "請大家檢查文字錯別字",
    taskLines: "檢查 Drive 附件連結\n更新 Demo 測試帳號說明",
    resourceTitle: "海報草稿",
    resourceUrl: "https://drive.google.com/file/d/poster/view",
  });
  const parsedWizard = parsePublishBundle(wizardJson);
  assert.equal(parsedWizard.tasks.length, 2);
  assert.equal(parsedWizard.announcements.length, 1);
  assert.equal(parsedWizard.resources.length, 1);
});
