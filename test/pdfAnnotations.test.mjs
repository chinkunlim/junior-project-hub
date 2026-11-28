/**
 * @file TDD tests for Drive file ID extraction, PDF annotation helpers, DemoRepository persistence, and SQL migration contract.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { DemoRepository } from "../web/src/adapters/demoRepository.ts";
import { extractDriveFileId } from "../web/src/domain/driveUrl.ts";
import { buildAnnotationDigestMarkdown, normalizeClientRects } from "../web/src/domain/pdfAnnotations.ts";

const SEED = JSON.parse(fs.readFileSync(path.resolve("seed/project-seed.json"), "utf8"));

/**
 * Create an in-memory StorageLike mock for DemoRepository tests.
 * @returns In-memory storage object.
 */
function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("extractDriveFileId extracts file IDs from Drive and Docs URLs", () => {
  assert.equal(extractDriveFileId("https://drive.google.com/file/d/1AbC_dEf-123/view?usp=drivesdk"), "1AbC_dEf-123");
  assert.equal(extractDriveFileId("https://drive.google.com/open?id=1XyZ999"), "1XyZ999");
  assert.equal(extractDriveFileId("https://docs.google.com/document/d/1DocId_77/edit"), "1DocId_77");
  assert.equal(extractDriveFileId("https://github.com/example/repo"), "");
});

test("normalizeClientRects normalizes selection boxes into clamped [0..1] page coordinates", () => {
  const rects = normalizeClientRects(
    [
      { left: 150, top: 200, width: 200, height: 20 },
      { left: 100, top: 200, width: 0, height: 20 },
    ],
    { left: 100, top: 100, width: 500, height: 1000 },
  );
  assert.equal(rects.length, 1);
  assert.deepEqual(rects[0], { x: 0.1, y: 0.1, w: 0.4, h: 0.02 });
});

test("buildAnnotationDigestMarkdown groups highlights and notes by page for study organization", () => {
  const md = buildAnnotationDigestMarkdown("專題製作修課辦法1113.pdf", [
    {
      id: "a2",
      resource_id: "res-1",
      page_number: 3,
      kind: "note",
      color: "mint",
      quote: "",
      note: "記得確認口試日期",
      rects: [],
      author_email: "admin@ndhu.edu.tw",
      author_name: "王小明",
      created_at: "2026-11-28T07:00:00Z",
      updated_at: "2026-11-28T07:00:00Z",
    },
    {
      id: "a1",
      resource_id: "res-1",
      page_number: 1,
      kind: "highlight",
      color: "yellow",
      quote: "須於大三下學期完成專題計畫書審查",
      note: "重要期限",
      rects: [{ x: 0.1, y: 0.2, w: 0.5, h: 0.02 }],
      author_email: "member@ndhu.edu.tw",
      author_name: "組員A",
      created_at: "2026-11-28T06:00:00Z",
      updated_at: "2026-11-28T06:00:00Z",
    },
  ]);
  assert.match(md, /# 專題製作修課辦法1113\.pdf — 劃記與筆記整理/);
  assert.ok(md.indexOf("第 1 頁") < md.indexOf("第 3 頁"));
  assert.match(md, /> 須於大三下學期完成專題計畫書審查/);
  assert.match(md, /重要期限/);
  assert.match(md, /記得確認口試日期/);
});

test("DemoRepository creates, updates, and deletes resource_annotations", async () => {
  const repo = new DemoRepository({ seed: SEED, storage: createMemoryStorage() });
  await repo.login({ email: "s001@example.edu" });
  const initial = await repo.getDataset();
  const targetRes = initial.resources[0];
  assert.ok(targetRes, "seed dataset should have at least one resource");

  const created = await repo.createResourceAnnotation({
    resource_id: targetRes.id,
    page_number: 2,
    kind: "highlight",
    color: "yellow",
    quote: "測試劃記文字",
    note: "這段很重要",
    rects: [{ x: 0.12, y: 0.34, w: 0.45, h: 0.025 }],
  });
  assert.equal(created.page_number, 2);
  assert.equal(created.quote, "測試劃記文字");

  await repo.updateResourceAnnotation(created.id, { note: "更新後的筆記", color: "sky" });
  const afterUpdate = await repo.getDataset();
  const found = afterUpdate.resource_annotations.find((a) => a.id === created.id);
  assert.equal(found?.note, "更新後的筆記");
  assert.equal(found?.color, "sky");

  await repo.deleteResourceAnnotation(created.id);
  const afterDelete = await repo.getDataset();
  assert.equal(afterDelete.resource_annotations.some((a) => a.id === created.id), false);
});

test("Supabase migration 011_resource_annotations.sql defines table and RLS non-destructively", () => {
  const sql = fs.readFileSync(
    path.resolve("supabase/migrations/011_resource_annotations.sql"),
    "utf8",
  );
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.resource_annotations/i);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/i);
  assert.doesNotMatch(sql, /DROP TABLE/i);
});
