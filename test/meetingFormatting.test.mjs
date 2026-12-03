/**
 * @file Unit tests for meeting note numbered-point parsing and literal newline normalization.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { parseNumberedPoints } from "../web/src/domain/meetingFormatting.ts";

test("parseNumberedPoints splits inline numbered summary into intro and ordered items", () => {
  const raw = "與老師進行第一次討論，確認以下方向： 1. 投稿與 IRB：目標 1 月送出。 2. 實驗設計：改為雙組。 3. 文獻：納入年齡層。";
  const parsed = parseNumberedPoints(raw);
  assert.equal(parsed.intro, "與老師進行第一次討論，確認以下方向：");
  assert.deepEqual(parsed.items, [
    "投稿與 IRB：目標 1 月送出。",
    "實驗設計：改為雙組。",
    "文獻：納入年齡層。",
  ]);
});

test("parseNumberedPoints normalizes escaped \\n sequences and parses numbered feedback", () => {
  const raw = "1. 第 3 章不夠具體。\\n2. 第 5 章需說明問卷。\\n3. 樣本數須再提高。";
  const parsed = parseNumberedPoints(raw);
  assert.equal(parsed.intro, "");
  assert.deepEqual(parsed.items, [
    "第 3 章不夠具體。",
    "第 5 章需說明問卷。",
    "樣本數須再提高。",
  ]);
});

test("parseNumberedPoints preserves plain prose when no numbered list is present", () => {
  const raw = "簡短討論下週進度。\n預計週五完成初稿。";
  const parsed = parseNumberedPoints(raw);
  assert.equal(parsed.intro, "簡短討論下週進度。\n預計週五完成初稿。");
  assert.deepEqual(parsed.items, []);
});
