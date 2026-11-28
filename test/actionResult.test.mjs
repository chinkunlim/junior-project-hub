/**
 * @file TDD tests for ensureActionSucceeded: failed repository writes must surface as errors so callers keep unsaved drafts.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { ensureActionSucceeded } from "../web/src/domain/actionResult.ts";

test("ensureActionSucceeded passes on success and throws with the given message on failure", () => {
  assert.doesNotThrow(() => ensureActionSucceeded(true, "不會用到"));
  assert.throws(() => ensureActionSucceeded(false, "筆記未存到 Supabase"), /筆記未存到 Supabase/);
});
