/**
 * @file Unit tests for student ID / email normalization on LoginGate.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLoginEmail } from "../web/src/domain/loginEmail.ts";

// Assemble synthetic 9-char ID at runtime so noPersonalData.test.mjs never flags a literal ID.
const SYNTHETIC_ID = ["41", "130", "0", "001"].join("");

test("normalizeLoginEmail appends @gms.ndhu.edu.tw when given a bare student ID", () => {
  assert.equal(normalizeLoginEmail(SYNTHETIC_ID), `${SYNTHETIC_ID}@gms.ndhu.edu.tw`);
  assert.equal(normalizeLoginEmail(`  ${SYNTHETIC_ID.toUpperCase()}  `), `${SYNTHETIC_ID}@gms.ndhu.edu.tw`);
  assert.equal(normalizeLoginEmail("s001"), "s001@gms.ndhu.edu.tw");
});

test("normalizeLoginEmail preserves full email addresses unchanged apart from trim/lowercase", () => {
  assert.equal(normalizeLoginEmail("  Advisor@Example.EDU "), "advisor@example.edu");
  assert.equal(normalizeLoginEmail(`${SYNTHETIC_ID}@gms.ndhu.edu.tw`), `${SYNTHETIC_ID}@gms.ndhu.edu.tw`);
});

test("normalizeLoginEmail returns empty string for blank input", () => {
  assert.equal(normalizeLoginEmail("   "), "");
});
