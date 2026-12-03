/**
 * @file Unit tests for zero-dependency Markdown block and inline token parser.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { parseInlineMarkdown, parseMarkdownBlocks } from "../web/src/domain/markdownBlocks.ts";

test("parseMarkdownBlocks parses headings, GFM pipe tables, bullet lists, and ordered lists", () => {
  const md = [
    "### 【一、六大階段分工】",
    "| 成員 | 階段一 | 階段二 |",
    "|---|---|---|",
    "| 林錦坤 | 主責：主題設計 | 主責：系統架構 |",
    "| 許宸瑄 | 主責：文獻探討 | 主責：計畫書定稿 |",
    "",
    "- 為避免名詞對不上，週日晚上校對。",
    "- 統一於 12/08 寄給老師 Review。",
    "",
    "1. 第一區：事件選擇區",
    "2. 第二區：怪獸養成區",
  ].join("\n");

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0].type, "heading");
  assert.equal(blocks[0].text, "【一、六大階段分工】");

  assert.equal(blocks[1].type, "table");
  assert.deepEqual(blocks[1].headers, ["成員", "階段一", "階段二"]);
  assert.equal(blocks[1].rows.length, 2);
  assert.deepEqual(blocks[1].rows[0], ["林錦坤", "主責：主題設計", "主責：系統架構"]);

  assert.equal(blocks[2].type, "ul");
  assert.equal(blocks[2].items.length, 2);

  assert.equal(blocks[3].type, "ol");
  assert.deepEqual(blocks[3].items, ["第一區：事件選擇區", "第二區：怪獸養成區"]);
});

test("parseMarkdownBlocks still splits inline numbered summaries and escaped \\n", () => {
  const raw = "確認以下方向： 1. 投稿與 IRB：目標 1 月。 2. 實驗設計：改為雙組。\\n3. 文獻：納入年齡層。";
  const blocks = parseMarkdownBlocks(raw);
  assert.equal(blocks[0].type, "paragraph");
  assert.equal(blocks[0].text, "確認以下方向：");
  assert.equal(blocks[1].type, "ol");
  assert.deepEqual(blocks[1].items, [
    "投稿與 IRB：目標 1 月。",
    "實驗設計：改為雙組。",
    "文獻：納入年齡層。",
  ]);
});

test("parseInlineMarkdown parses bold, inline code, safe links, and blocks unsafe javascript: links", () => {
  const tokens = parseInlineMarkdown("請於 **12/08** 更新 `SPEC-004`，見 [文件](https://example.com) 與 [壞連結](javascript:alert(1))");
  assert.ok(tokens.some((t) => t.type === "bold" && t.text === "12/08"));
  assert.ok(tokens.some((t) => t.type === "code" && t.text === "SPEC-004"));
  assert.ok(tokens.some((t) => t.type === "link" && t.href === "https://example.com" && t.text === "文件"));
  assert.ok(!tokens.some((t) => t.type === "link" && String(t.href).includes("javascript:")));
});

test("parseMarkdownBlocks preserves explicit ol start numbers after sub-bullets and marks nested lists", () => {
  const md = [
    "1. 第一大項",
    "  - 子項目 A",
    "2. 第二大項",
  ].join("\n");
  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0].type, "ol");
  assert.equal(blocks[0].start, 1);
  assert.equal(blocks[1].type, "ul");
  assert.equal(blocks[1].nested, true);
  assert.equal(blocks[2].type, "ol");
  assert.equal(blocks[2].start, 2);
});

test("parseMarkdownBlocks merges continuation answer lines directly onto the preceding list item", () => {
  const md = [
    "- **若遇到對不上怎麼辦？**",
    "  在第一區保留第 7 個萬用選項。",
    "- **若遇到複合焦慮怎麼辦？**",
    "  系統採主怪獸聚焦。",
  ].join("\n");
  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "ul");
  assert.deepEqual(blocks[0].items, [
    "**若遇到對不上怎麼辦？** 在第一區保留第 7 個萬用選項。",
    "**若遇到複合焦慮怎麼辦？** 系統採主怪獸聚焦。",
  ]);
});
