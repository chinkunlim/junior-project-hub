#!/usr/bin/env node
/**
 * @file Antigravity one-click meeting note publisher: parses JSON/Markdown notes,
 * archives Markdown to `docs/meetings/YYYY-MM-DD-<slug>.md`, and optionally syncs
 * `meeting_notes`, Action Item `tasks`, `schedule_events.feedback`, and `audit_logs` to Supabase.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadConfig, loadSupabaseScriptConfig, PROJECT_ROOT } from "../src/config/index.js";
import { createLogger, setupLogging } from "../src/config/logger.js";

const logger = createLogger("scripts/publish_meeting");

/**
 * Build a URL-safe filename slug from meeting date and title.
 * @param {string} title Meeting title.
 * @param {string} dateStr Date string YYYY-MM-DD.
 * @returns {string} Filename stem `YYYY-MM-DD-<slug>`.
 */
export function buildMeetingSlug(title, dateStr) {
  const datePart = (dateStr || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const slug = ascii || "meeting-note";
  return `${datePart}-${slug.slice(0, 40)}`;
}

/**
 * Parse an Action Item markdown line (`- [ ] title | email | YYYY-MM-DD`).
 * @param {string} line Raw markdown bullet line.
 * @returns {{title: string, assignee_email: string, due_date: string|null}} Normalized action item.
 */
function parseActionLine(line) {
  const cleaned = line.replace(/^- \[[ xX]?\]\s*/, "").trim();
  const [title = "", email = "", due = ""] = cleaned.split("|").map((p) => p.trim());
  return {
    title,
    assignee_email: email,
    due_date: due || null,
  };
}

/**
 * Parse JSON or Markdown meeting note input into a normalized note structure.
 * @param {string} rawText Raw file text.
 * @param {string} ext File extension (`.json` or `.md`).
 * @returns {{title: string, meeting_type: string, meeting_date: string, attendees: string[], summary: string, advisor_feedback: string, related_event_id: string|null, action_items: Array<{title: string, assignee_email: string, due_date: string|null}>}} Parsed meeting object.
 */
export function parseMeetingInput(rawText, ext = ".json") {
  if (ext.toLowerCase() === ".json") {
    const data = JSON.parse(rawText);
    return {
      title: String(data.title || "未命名會議紀錄"),
      meeting_type: data.meeting_type === "advisor" ? "advisor" : "team",
      meeting_date: String(data.meeting_date || new Date().toISOString().slice(0, 10)).slice(0, 10),
      attendees: Array.isArray(data.attendees) ? data.attendees.map(String) : [],
      summary: String(data.summary || ""),
      advisor_feedback: String(data.advisor_feedback || ""),
      related_event_id: data.related_event_id ? String(data.related_event_id) : null,
      action_items: Array.isArray(data.action_items) ? data.action_items : [],
    };
  }
  const lines = rawText.split(/\r?\n/);
  const heading = lines.find((l) => l.startsWith("# "))?.slice(2).trim() || "未命名會議紀錄";
  const dateLine = lines.find((l) => l.includes("日期"))?.split(/[：:]/).slice(1).join(":").trim();
  const typeLine = lines.find((l) => l.includes("類型"))?.split(/[：:]/).slice(1).join(":").trim();
  const attLine = lines.find((l) => l.includes("出席"))?.split(/[：:]/).slice(1).join(":").trim() || "";
  const actionLines = lines.filter((l) => /^- \[[ xX]?\]/.test(l.trim()));
  const summaryLines = lines.filter((l) => l.trim() && !l.startsWith("#") && !l.startsWith("- "));
  return {
    title: heading,
    meeting_type: typeLine === "advisor" ? "advisor" : "team",
    meeting_date: (dateLine || new Date().toISOString().slice(0, 10)).slice(0, 10),
    attendees: attLine ? attLine.split(/[、,]/).map((s) => s.trim()).filter(Boolean) : [],
    summary: summaryLines.join("\n"),
    advisor_feedback: "",
    related_event_id: null,
    action_items: actionLines.map(parseActionLine),
  };
}

/**
 * Render a structured Markdown archive document for `docs/meetings/`.
 * @param {{title: string, meeting_type: string, meeting_date: string, attendees: string[], summary: string, advisor_feedback: string, action_items: Array<{title: string, assignee_email: string, due_date: string|null}>}} note Normalized meeting note.
 * @returns {string} Markdown text.
 */
export function renderMeetingMarkdown(note) {
  const actions = note.action_items.length
    ? note.action_items.map((a) => `- [ ] ${a.title} | ${a.assignee_email || "未指派"} | ${a.due_date || "未定"}`).join("\n")
    : "- （無待辦行動項目）";
  return [
    `# ${note.title}`,
    "",
    `- **日期**：${note.meeting_date}`,
    `- **類型**：${note.meeting_type === "advisor" ? "指導老師 Meeting (advisor)" : "組內討論 (team)"}`,
    `- **出席人員**：${note.attendees.join("、") || "未填寫"}`,
    "",
    "## 討論重點與決議",
    note.summary || "（無摘要）",
    "",
    note.advisor_feedback ? `## 指導老師回饋\n${note.advisor_feedback}\n` : "",
    "## Action Items（待辦轉換）",
    actions,
    "",
  ].filter(Boolean).join("\n");
}

/**
 * Push parsed meeting note, converted tasks, and audit entry to Supabase REST API.
 * @param {object} note Parsed meeting note.
 * @param {{supabaseUrl: string, serviceRoleKey: string}} creds Supabase URL and service key.
 * @returns {Promise<{synced: boolean, createdTasks: number}>} Sync summary.
 */
async function syncNoteToSupabase(note, creds) {
  if (!creds.supabaseUrl || !creds.serviceRoleKey) return { synced: false, createdTasks: 0 };
  const headers = {
    "Content-Type": "application/json",
    apikey: creds.serviceRoleKey,
    Authorization: `Bearer ${creds.serviceRoleKey}`,
    Prefer: "return=representation",
  };
  const postJson = async (table, payload) => {
    const res = await fetch(`${creds.supabaseUrl}/rest/v1/${table}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Supabase ${table} 寫入失敗 (${res.status})`);
    return res.json();
  };
  await postJson("meeting_notes", {
    meeting_type: note.meeting_type,
    title: note.title,
    meeting_date: note.meeting_date,
    attendees: note.attendees,
    summary: note.summary,
    advisor_feedback: note.advisor_feedback,
    related_event_id: note.related_event_id,
    action_items: note.action_items,
    created_by: "antigravity-publisher",
  });
  for (const item of note.action_items) {
    await postJson("tasks", {
      title: item.title,
      description: `自動轉自 Antigravity 會議紀錄「${note.title}」(${note.meeting_date})`,
      status: "todo",
      priority: "medium",
      assignees: item.assignee_email ? [item.assignee_email] : [],
      due_date: item.due_date,
      tags: [note.meeting_type === "advisor" ? "老師交代" : "會議待辦"],
      created_by: "antigravity-publisher",
    });
  }
  await postJson("audit_logs", {
    actor_email: "antigravity-publisher",
    actor_name: "Antigravity Publisher",
    module: "meetings",
    action: "create",
    target_id: buildMeetingSlug(note.title, note.meeting_date),
    target_title: note.title,
    after_data: { action_items: note.action_items.length },
    summary: `透過 publish_meeting.mjs 發佈會議紀錄並建立 ${note.action_items.length} 項任務`,
  });
  return { synced: true, createdTasks: note.action_items.length };
}

/**
 * Archive a meeting note to Markdown and optionally sync to Supabase.
 * @param {{inputPath: string, outDir?: string, dryRun?: boolean}} options Publisher options.
 * @returns {Promise<{archivePath: string, note: object, syncResult: {synced: boolean, createdTasks: number}}>} Publication result.
 */
export async function publishMeetingNote(options) {
  const rawText = fs.readFileSync(options.inputPath, "utf-8");
  const note = parseMeetingInput(rawText, path.extname(options.inputPath));
  const outDir = options.outDir || path.join(PROJECT_ROOT, "docs", "meetings");
  fs.mkdirSync(outDir, { recursive: true });
  const archivePath = path.join(outDir, `${buildMeetingSlug(note.title, note.meeting_date)}.md`);
  fs.writeFileSync(archivePath, renderMeetingMarkdown(note), "utf-8");
  logger.info(`archived meeting markdown: ${archivePath}`);

  let syncResult = { synced: false, createdTasks: 0 };
  if (!options.dryRun) {
    const creds = loadSupabaseScriptConfig();
    syncResult = await syncNoteToSupabase(note, creds);
  }
  return { archivePath, note, syncResult };
}

/**
 * Parse CLI arguments and execute meeting publisher.
 * @param {string[]} [argv=process.argv.slice(2)] Command-line arguments.
 * @returns {Promise<number>} Process exit code.
 */
export async function main(argv = process.argv.slice(2)) {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log("Usage: node scripts/publish_meeting.mjs --input <note.json|note.md> [--out-dir docs/meetings] [--dry-run]");
    return 0;
  }
  const config = loadConfig();
  setupLogging(config);
  const inputIdx = argv.indexOf("--input");
  const inputPath = inputIdx >= 0 ? argv[inputIdx + 1] : "";
  if (!inputPath) {
    console.error("Missing --input <path>. Run with --help for usage.");
    return 1;
  }
  const outIdx = argv.indexOf("--out-dir");
  const outDir = outIdx >= 0 ? argv[outIdx + 1] : undefined;
  const dryRun = argv.includes("--dry-run");
  const res = await publishMeetingNote({ inputPath: path.resolve(inputPath), outDir, dryRun });
  console.log(`Archived: ${res.archivePath} | Supabase synced=${res.syncResult.synced} tasks=${res.syncResult.createdTasks}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().then((code) => {
    process.exitCode = code;
  });
}
