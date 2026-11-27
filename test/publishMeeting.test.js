/**
 * @file Unit tests for scripts/publish_meeting.mjs (Antigravity meeting note publisher).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  buildMeetingSlug,
  parseMeetingInput,
  publishMeetingNote,
  renderMeetingMarkdown,
} from "../scripts/publish_meeting.mjs";

test("parseMeetingInput parses structured JSON meeting notes with action items", () => {
  const raw = JSON.stringify({
    title: "指導老師第 2 次研究設計確認會",
    meeting_type: "advisor",
    meeting_date: "2026-12-03",
    attendees: ["王小明", "陳小華", "黃老師"],
    summary: "定案四類認知扭曲與危機轉介流程。",
    advisor_feedback: "建議先凍結 JSON Prompt 再進行前導測試。",
    action_items: [
      { title: "完成 IRB 知情同意書終稿", assignee_email: "s004@example.edu", due_date: "2026-12-10" },
    ],
  });

  const parsed = parseMeetingInput(raw, ".json");
  assert.equal(parsed.meeting_type, "advisor");
  assert.equal(parsed.action_items.length, 1);
  assert.equal(parsed.action_items[0].assignee_email, "s004@example.edu");
});

test("parseMeetingInput parses Markdown meeting notes and action items", () => {
  const md = [
    "# 組內週會 #9：怪獸視覺原型確認",
    "- 日期：2026-12-01",
    "- 類型：team",
    "- 出席：王小明, 李小美",
    "",
    "## 討論重點",
    "確認六隻情緒小怪獸的配色與表情狀態。",
    "",
    "## Action Items",
    "- [ ] 完成 6 隻小怪獸線稿 | s003@example.edu | 2026-12-08",
  ].join("\n");

  const parsed = parseMeetingInput(md, ".md");
  assert.equal(parsed.meeting_date, "2026-12-01");
  assert.equal(parsed.meeting_type, "team");
  assert.equal(parsed.action_items.length, 1);
  assert.equal(parsed.action_items[0].due_date, "2026-12-08");
});

test("publishMeetingNote archives Markdown to target dir in dry-run/local mode", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jph-meeting-"));
  const inputPath = path.join(tmpDir, "note.json");
  const outDir = path.join(tmpDir, "meetings");
  fs.writeFileSync(
    inputPath,
    JSON.stringify({
      title: "IRB 送審前會議",
      meeting_type: "advisor",
      meeting_date: "2026-12-15",
      attendees: ["王小明", "張小芸"],
      summary: "確認招募對象與去識別化流程。",
      action_items: [{ title: "寄出量表授權申請", assignee_email: "s002@example.edu", due_date: "2026-12-20" }],
    }),
    "utf-8",
  );

  const result = await publishMeetingNote({ inputPath, outDir, dryRun: true });
  assert.ok(result.archivePath.endsWith("2026-12-15-irb.md") || result.archivePath.includes("2026-12-15-"));
  assert.equal(fs.existsSync(result.archivePath), true);

  const mdContent = renderMeetingMarkdown(result.note);
  assert.ok(mdContent.includes("IRB 送審前會議"));
  assert.ok(mdContent.includes("寄出量表授權申請"));
  assert.equal(buildMeetingSlug("IRB 送審前會議", "2026-12-15").startsWith("2026-12-15-"), true);
});
