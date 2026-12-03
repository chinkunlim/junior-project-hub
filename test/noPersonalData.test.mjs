/**
 * @file Privacy guard (ISSUE-010): the repository is public, so no git-tracked text file may contain a
 * student-ID-style email or a bare NDHU student ID. Demo/test data must use the fake roster (s001@example.edu …).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STUDENT_EMAIL = /\b[0-9A-Z]{9}@gms\.ndhu\.edu\.tw\b/i;
// NDHU student IDs: 41 + 3 digits + digit-or-letter + 3 digits (e.g. 411300001, 41130B001).
const STUDENT_ID = /\b41[0-9]{3}[0-9A-Z][0-9]{3}\b/;
const SKIP = /\.(webp|png|jpe?g|gif|ico|svg|woff2?|pdf|zip|bundle)$|^pnpm-lock\.yaml$/i;

/**
 * List git-tracked text files that should be scanned.
 * @returns {string[]} Repo-relative paths.
 */
function trackedTextFiles() {
  const out = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf-8" });
  return out.split("\n").filter((f) => f && !SKIP.test(f));
}

test("privacy patterns recognise real-looking student emails and IDs", () => {
  assert.match("contact 411300099@gms.ndhu.edu.tw", STUDENT_EMAIL);
  assert.match("學號 41130B099", STUDENT_ID);
  assert.match("學號 411300099", STUDENT_ID);
  assert.doesNotMatch("s001@example.edu advisor@gms.ndhu.edu.tw", STUDENT_EMAIL);
});

test("no git-tracked file contains a student email or student ID", () => {
  const hits = [];
  for (const rel of trackedTextFiles()) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const text = fs.readFileSync(abs, "utf-8");
    text.split("\n").forEach((line, i) => {
      if (STUDENT_EMAIL.test(line) || STUDENT_ID.test(line)) hits.push(`${rel}:${i + 1}`);
    });
  }
  assert.deepEqual(hits, [], `personal data found — replace with the fake roster:\n${hits.join("\n")}`);
});
