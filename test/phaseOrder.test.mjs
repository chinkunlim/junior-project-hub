/**
 * @file Unit tests for automatic phase title renumbering when phases are reordered.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renumberPhaseTitle } from "../web/src/domain/phaseOrder.ts";
import { buildInitialDemoDataset } from "../web/src/adapters/seedBuilder.ts";
import { applyReorderPhases } from "../web/src/adapters/demoPhaseActions.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const seed = JSON.parse(fs.readFileSync(path.join(ROOT, "seed/project-seed.json"), "utf-8"));

test("renumberPhaseTitle updates Chinese and numeric phase prefixes to match new order", () => {
  assert.equal(renumberPhaseTitle("階段二：計畫書撰寫與系統開發", 1), "階段一：計畫書撰寫與系統開發");
  assert.equal(renumberPhaseTitle("階段一：研究構想與文獻探討", 2), "階段二：研究構想與文獻探討");
  assert.equal(renumberPhaseTitle("階段 10：結案發表", 3), "階段三：結案發表");
  assert.equal(renumberPhaseTitle("2. 系統開發", 1), "1. 系統開發");
  assert.equal(renumberPhaseTitle("補充階段（無編號）", 4), "補充階段（無編號）");
});

test("applyReorderPhases updates both phase order and 階段一/二/三 title prefixes", () => {
  const ds = buildInitialDemoDataset(seed);
  const admin = ds.member_profiles.find((m) => m.role === "admin");
  const ids = ds.phases.map((p) => p.id);
  const swapped = [ids[1], ids[0], ...ids.slice(2)];

  const next = applyReorderPhases(ds, admin, swapped);
  assert.equal(next.phases[0].id, ids[1]);
  assert.equal(next.phases[0].order, 1);
  assert.match(next.phases[0].title, /^階段一：/);
  assert.equal(next.phases[1].id, ids[0]);
  assert.equal(next.phases[1].order, 2);
  assert.match(next.phases[1].title, /^階段二：/);
});
