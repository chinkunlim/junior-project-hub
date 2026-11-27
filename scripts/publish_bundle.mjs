#!/usr/bin/env node
/**
 * @file Antigravity multi-entity bundle publisher CLI: validates JSON bundle, archives meeting notes to `docs/meetings/`,
 * and syncs announcements, meetings, tasks, phases, discussions, resources, and audit logs to Supabase.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadConfig, loadSupabaseScriptConfig, PROJECT_ROOT } from "../src/config/index.js";
import { createLogger, setupLogging } from "../src/config/logger.js";
import { parsePublishBundle } from "../web/src/domain/publishBundle.ts";
import { buildMeetingSlug, renderMeetingMarkdown } from "./publish_meeting.mjs";

const logger = createLogger("scripts/publish_bundle");

/**
 * Archive every meeting note inside a bundle to `docs/meetings/` as Markdown.
 * @param {ReturnType<typeof parsePublishBundle>} bundle Validated bundle payload.
 * @param {string} outDir Target directory path.
 * @returns {string[]} Written Markdown file paths.
 */
function archiveBundleMeetings(bundle, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  return bundle.meeting_notes.map((note) => {
    const slug = buildMeetingSlug(note.title, note.meeting_date);
    const md = renderMeetingMarkdown({ ...note, attendees: [...note.attendees], action_items: [...(note.action_items || [])] });
    const filePath = path.join(outDir, `${slug}.md`);
    fs.writeFileSync(filePath, md, "utf-8");
    return filePath;
  });
}

/**
 * Push all bundle entities and an audit trail record via Supabase REST API using Service Role key.
 * @param {ReturnType<typeof parsePublishBundle>} bundle Validated bundle payload.
 * @param {{supabaseUrl: string, serviceRoleKey: string}} creds Supabase credentials.
 * @returns {Promise<{synced: boolean, counts: Record<string, number>}>} Sync result counts.
 */
async function syncBundleToSupabase(bundle, creds) {
  if (!creds.supabaseUrl || !creds.serviceRoleKey) return { synced: false, counts: {} };
  const headers = { "Content-Type": "application/json", apikey: creds.serviceRoleKey, Authorization: `Bearer ${creds.serviceRoleKey}`, Prefer: "return=representation" };
  /**
   * Perform POST or PATCH request to Supabase REST API.
   * @param {string} method HTTP method.
   * @param {string} endpoint Table path and query.
   * @param {object} payload JSON body.
   */
  const callApi = async (method, endpoint, payload) => {
    const res = await fetch(`${creds.supabaseUrl}/rest/v1/${endpoint}`, { method, headers, body: JSON.stringify(payload) });
    if (!res.ok) throw new Error(`Supabase ${endpoint} 寫入失敗 (${res.status})`);
  };
  for (const a of bundle.announcements) await callApi("POST", "announcements", { ...a, author_email: "antigravity-publisher", author_name: "Antigravity Publisher" });
  for (const m of bundle.meeting_notes) await callApi("POST", "meeting_notes", { ...m, created_by: "antigravity-publisher" });
  for (const t of bundle.tasks) await callApi("POST", "tasks", { ...t, status: "todo", created_by: "antigravity-publisher" });
  for (const p of bundle.phase_updates) { const { phase_id, ...patch } = p; await callApi("PATCH", `phases?id=eq.${encodeURIComponent(phase_id)}`, patch); }
  for (const d of bundle.discussions) await callApi("POST", "discussions", { ...d, author_email: "antigravity-publisher", status: "open", replies: [], converted_task_ids: [] });
  for (const r of bundle.resources) await callApi("POST", "resources", { ...r, source: "manual", added_by: "antigravity-publisher" });
  for (const ev of bundle.schedule_events) await callApi("POST", "schedule_events", { ...ev, status: "upcoming", feedback: "", checklist: [] });
  await callApi("POST", "audit_logs", { actor_email: "antigravity-publisher", actor_name: "Antigravity Publisher", module: "bundle", action: "create", target_id: bundle.bundle_title, target_title: bundle.bundle_title, summary: `批次發佈「${bundle.bundle_title}」` });
  return { synced: true, counts: { announcements: bundle.announcements.length, meeting_notes: bundle.meeting_notes.length, tasks: bundle.tasks.length, phase_updates: bundle.phase_updates.length, discussions: bundle.discussions.length, resources: bundle.resources.length, schedule_events: bundle.schedule_events.length } };
}

/**
 * Validate, archive Markdown, and optionally publish a multi-entity AI bundle JSON file.
 * @param {{inputPath: string, outDir?: string, dryRun?: boolean}} options CLI options.
 * @returns {Promise<{bundle: ReturnType<typeof parsePublishBundle>, archivedFiles: string[], syncResult: {synced: boolean, counts: Record<string, number>}}>} Publish execution result.
 */
export async function publishBundleFile(options) {
  const bundle = parsePublishBundle(fs.readFileSync(options.inputPath, "utf-8"));
  const archivedFiles = archiveBundleMeetings(bundle, options.outDir || path.join(PROJECT_ROOT, "docs", "meetings"));
  logger.info(`validated bundle "${bundle.bundle_title}" (archived ${archivedFiles.length} meeting files)`);
  const syncResult = options.dryRun ? { synced: false, counts: {} } : await syncBundleToSupabase(bundle, loadSupabaseScriptConfig());
  return { bundle, archivedFiles, syncResult };
}

/**
 * Parse CLI arguments and run multi-entity bundle publisher.
 * @param {string[]} [argv=process.argv.slice(2)] Command-line arguments.
 * @returns {Promise<number>} Process exit code.
 */
export async function main(argv = process.argv.slice(2)) {
  if (argv.includes("--help") || argv.includes("-h")) { console.log("Usage: node scripts/publish_bundle.mjs --file <bundle.json> [--out-dir docs/meetings] [--dry-run]"); return 0; }
  setupLogging(loadConfig());
  const fileIdx = argv.indexOf("--file");
  const filePath = fileIdx >= 0 ? argv[fileIdx + 1] : "";
  if (!filePath) { console.error("Missing --file <path>. Run with --help for usage."); return 1; }
  const outIdx = argv.indexOf("--out-dir");
  const res = await publishBundleFile({ inputPath: path.resolve(filePath), outDir: outIdx >= 0 ? argv[outIdx + 1] : undefined, dryRun: argv.includes("--dry-run") });
  console.log(`Bundle "${res.bundle.bundle_title}" archived=${res.archivedFiles.length} synced=${res.syncResult.synced}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().then((code) => { process.exitCode = code; });
}
