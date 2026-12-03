/**
 * @file BDD/TDD unit tests for automated Google Drive resource reconciliation and deduplication (SPEC-004).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { computeDriveSyncPlan, formatDriveSyncToast, hasDriveSyncChanges } from "../web/src/domain/driveSync.ts";

/**
 * Build a ResourceItem fixture for Drive sync tests.
 * @param overrides Partial ResourceItem fields.
 * @returns Complete ResourceItem object.
 */
function makeResource(overrides) {
  return {
    id: "res-1",
    title: "02 專題計劃書 / 計畫書.docx",
    category: "docs",
    url: "https://drive.google.com/file/d/file-aaa/view?usp=drivesdk",
    description: "同步自 Google Drive (application/vnd.openxmlformats-officedocument.wordprocessingml.document) · 更新於 2026-10-20",
    source: "gas_drive",
    added_by: "member@example.edu",
    updated_at: "2026-10-20T10:00:00.000Z",
    ...overrides,
  };
}

test("computeDriveSyncPlan deduplicates multiple gas_drive rows with the same Drive File ID", () => {
  const existing = [
    makeResource({ id: "res-old-1", url: "https://drive.google.com/file/d/file-aaa/view?usp=drivesdk", updated_at: "2026-10-20T08:00:00.000Z" }),
    makeResource({ id: "res-newest", url: "https://drive.google.com/file/d/file-aaa/view?usp=sharing", updated_at: "2026-10-21T09:00:00.000Z" }),
    makeResource({ id: "res-old-2", url: "https://drive.google.com/open?id=file-aaa", updated_at: "2026-10-20T09:00:00.000Z" }),
  ];
  const driveFiles = [
    {
      title: "02 專題計劃書 / 計畫書.docx",
      url: "https://drive.google.com/file/d/file-aaa/view?usp=drivesdk",
      category: "docs",
      description: "同步自 Google Drive (application/vnd.openxmlformats-officedocument.wordprocessingml.document) · 更新於 2026-10-20",
      source: "gas_drive",
    },
  ];

  const plan = computeDriveSyncPlan(existing, driveFiles);
  assert.deepEqual(plan.toCreate, []);
  assert.deepEqual(plan.toUpdate, []);
  assert.deepEqual(plan.toArchive.sort(), ["res-old-1", "res-old-2"]);
  assert.equal(hasDriveSyncChanges(plan), true);
});

test("computeDriveSyncPlan updates renamed or modified Drive files while preserving custom descriptions", () => {
  const existing = [
    makeResource({
      id: "res-1",
      title: "02 專題計劃書 / 腦中的小怪獸製造所.docx",
      url: "https://drive.google.com/file/d/file-aaa/view?usp=drivesdk",
      description: "同步自 Google Drive (application/msword) · 更新於 2026-10-20",
    }),
    makeResource({
      id: "res-2",
      title: "02 專題計劃書 / 專題完整資料.md",
      url: "https://drive.google.com/file/d/file-bbb/view?usp=drivesdk",
      description: "組員手寫的重要備註：老師說這份要看第三章",
    }),
  ];
  const driveFiles = [
    {
      title: "02 專題計劃書 / 腦中的小怪獸製造所 v1.0.docx",
      url: "https://drive.google.com/file/d/file-aaa/view?usp=drivesdk",
      category: "docs",
      description: "同步自 Google Drive (application/msword) · 更新於 2026-12-03",
      source: "gas_drive",
    },
    {
      title: "02 專題計劃書 / 專題完整資料 v2.md",
      url: "https://drive.google.com/file/d/file-bbb/view?usp=drivesdk",
      category: "docs",
      description: "同步自 Google Drive (text/markdown) · 更新於 2026-12-03",
      source: "gas_drive",
    },
  ];

  const plan = computeDriveSyncPlan(existing, driveFiles);
  assert.equal(plan.toCreate.length, 0);
  assert.equal(plan.toArchive.length, 0);
  assert.equal(plan.toUpdate.length, 2);
  assert.deepEqual(plan.toUpdate[0], {
    id: "res-1",
    patch: {
      title: "02 專題計劃書 / 腦中的小怪獸製造所 v1.0.docx",
      description: "同步自 Google Drive (application/msword) · 更新於 2026-12-03",
    },
  });
  // Custom note on res-2 must be preserved; only title is updated.
  assert.deepEqual(plan.toUpdate[1], {
    id: "res-2",
    patch: {
      title: "02 專題計劃書 / 專題完整資料 v2.md",
    },
  });
});

test("computeDriveSyncPlan archives deleted gas_drive files and leaves manual/github resources untouched", () => {
  const existing = [
    makeResource({ id: "res-deleted", url: "https://drive.google.com/file/d/file-gone/view", source: "gas_drive" }),
    makeResource({ id: "res-manual", url: "https://drive.google.com/file/d/file-manual/view", source: "manual", title: "手動連結" }),
    makeResource({ id: "res-gh", url: "https://github.com/org/repo", source: "github", category: "github", title: "GitHub Repo" }),
  ];
  const driveFiles = [
    {
      title: "02 專題計劃書 / 新檔案.docx",
      url: "https://drive.google.com/file/d/file-new/view",
      category: "docs",
      description: "同步自 Google Drive (application/msword) · 更新於 2026-12-03",
      source: "gas_drive",
    },
    {
      title: "02 專題計劃書 / 手動連結",
      url: "https://drive.google.com/file/d/file-manual/view?usp=sharing",
      category: "docs",
      description: "同步自 Google Drive (application/pdf) · 更新於 2026-12-03",
      source: "gas_drive",
    },
  ];

  const plan = computeDriveSyncPlan(existing, driveFiles);
  assert.deepEqual(plan.toArchive, ["res-deleted"]);
  assert.equal(plan.toCreate.length, 1);
  assert.equal(plan.toCreate[0].title, "02 專題計劃書 / 新檔案.docx");
  assert.equal(plan.toUpdate.length, 0);
});

test("formatDriveSyncToast formats concise summary for auto and manual sync", () => {
  const emptyPlan = computeDriveSyncPlan([], []);
  assert.equal(hasDriveSyncChanges(emptyPlan), false);
  assert.equal(formatDriveSyncToast(emptyPlan, true), undefined);
  assert.equal(formatDriveSyncToast(emptyPlan, false), "Drive 清單已是最新（共 0 筆）");

  const activePlan = {
    toCreate: [{ title: "a", url: "https://drive.google.com/file/d/1/view", source: "gas_drive" }],
    toUpdate: [{ id: "r2", patch: { title: "b" } }],
    toArchive: ["r3", "r4"],
    totalDriveFiles: 2,
  };
  assert.equal(
    formatDriveSyncToast(activePlan, true),
    "已自動同步 Drive：新增 1 筆、更新 1 筆、清理 2 筆重複或已移除檔案",
  );
  assert.equal(
    formatDriveSyncToast(activePlan, false),
    "已同步 Drive 清單：新增 1 筆、更新 1 筆、清理 2 筆重複或已移除檔案",
  );
});
