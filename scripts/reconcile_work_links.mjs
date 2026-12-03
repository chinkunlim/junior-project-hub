#!/usr/bin/env node
/**
 * @file Reconcile existing database records across tasks, phase_checklists, meeting_notes, and discussions.
 * Usage:
 *   node scripts/reconcile_work_links.mjs --dry-run
 *   node scripts/reconcile_work_links.mjs --apply
 */
import { pathToFileURL } from "node:url";
import { loadConfig, loadSupabaseScriptConfig } from "../src/config/index.js";
import { createLogger, setupLogging } from "../src/config/logger.js";
import { computeWorkReconcilePlan } from "../web/src/domain/workSync.ts";

const logger = createLogger("scripts/reconcile_work_links");

/**
 * Perform an authenticated Supabase REST API request using Service Role credentials.
 * @param {{supabaseUrl: string, serviceRoleKey: string}} creds Supabase URL and Service Role key.
 * @param {string} endpoint REST endpoint relative to `/rest/v1/`.
 * @param {RequestInit} [init] Optional fetch options.
 * @returns {Promise<unknown>} Parsed JSON response (or null for 204).
 */
async function restCall(creds, endpoint, init = {}) {
  const res = await fetch(`${creds.supabaseUrl}/rest/v1/${endpoint}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      apikey: creds.serviceRoleKey,
      Authorization: `Bearer ${creds.serviceRoleKey}`,
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Supabase ${endpoint} 失敗 (${res.status}): ${await res.text()}`);
  }
  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

/**
 * Fetch current tasks, phases, phase_checklists, meeting_notes, and discussions, then compute and optionally apply linkages.
 * @param {{ apply?: boolean }} [options] Execution options (`apply: true` persists changes to Supabase).
 * @returns {Promise<{ plan: ReturnType<typeof computeWorkReconcilePlan>, applied: boolean }>} Reconcile summary.
 */
export async function reconcileWorkLinks(options = {}) {
  const creds = loadSupabaseScriptConfig();
  if (!creds.supabaseUrl || !creds.serviceRoleKey) {
    throw new Error("缺少 SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY，請檢查 .env。");
  }

  const [tasks, phases, checklists, meeting_notes, discussions] = await Promise.all([
    restCall(creds, "tasks?select=*"),
    restCall(creds, "phases?select=*&order=order_index.asc"),
    restCall(creds, "phase_checklists?select=*"),
    restCall(creds, "meeting_notes?select=*"),
    restCall(creds, "discussions?select=*"),
  ]);

  const assembledPhases = phases.map((p) => ({
    ...p,
    checklist: checklists.filter((c) => c.phase_id === p.id),
  }));

  const plan = computeWorkReconcilePlan({
    tasks,
    phases: assembledPhases,
    meeting_notes,
    discussions,
  });

  logger.info("work reconcile plan computed", {
    meetings: plan.meetingPatches.length,
    discussions: plan.discussionPatches.length,
    checklists: plan.checklistPatches.length,
  });

  if (!options.apply) {
    return { plan, applied: false };
  }

  const today = new Date().toISOString().slice(0, 10);
  for (const mp of plan.meetingPatches) {
    await restCall(creds, `meeting_notes?id=eq.${encodeURIComponent(mp.meetingId)}`, {
      method: "PATCH",
      body: JSON.stringify({ action_items: mp.nextActionItems }),
    });
  }
  for (const dp of plan.discussionPatches) {
    await restCall(creds, `discussions?id=eq.${encodeURIComponent(dp.discussionId)}`, {
      method: "PATCH",
      body: JSON.stringify({ converted_task_ids: dp.nextConvertedTaskIds }),
    });
  }
  for (const cp of plan.checklistPatches) {
    await restCall(creds, `phase_checklists?id=eq.${encodeURIComponent(cp.itemId)}`, {
      method: "PATCH",
      body: JSON.stringify({
        completed: cp.nextCompleted,
        completed_by: cp.nextCompleted ? "系統自動連動" : null,
        completed_at: cp.nextCompleted ? today : null,
      }),
    });
  }

  const total = plan.meetingPatches.length + plan.discussionPatches.length + plan.checklistPatches.length;
  if (total > 0) {
    await restCall(creds, "audit_logs", {
      method: "POST",
      body: JSON.stringify({
        actor_email: "system-reconcile",
        actor_name: "系統連動稽核",
        module: "tasks",
        action: "reconcile_links",
        target_id: "work_sync",
        target_title: "跨模組工作連動對齊",
        summary: `自動補齊連動：會議待辦 ${plan.meetingPatches.length} 筆、討論 ${plan.discussionPatches.length} 筆、階段細項 ${plan.checklistPatches.length} 筆`,
      }),
    });
  }

  logger.info("work reconcile plan applied", { total });
  return { plan, applied: true };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  setupLogging(loadConfig());
  const apply = process.argv.includes("--apply");
  reconcileWorkLinks({ apply })
    .then(({ plan, applied }) => {
      console.log(JSON.stringify({
        applied,
        meetingPatches: plan.meetingPatches.map((m) => ({
          meetingId: m.meetingId,
          meetingTitle: m.meetingTitle,
          linkedCount: m.linkedItems.length,
          items: m.linkedItems.map((i) => `${i.title} -> ${i.taskId}`),
        })),
        discussionPatches: plan.discussionPatches.map((d) => ({
          discussionId: d.discussionId,
          discussionTitle: d.discussionTitle,
          addedTaskIds: d.addedTaskIds,
        })),
        checklistPatches: plan.checklistPatches,
      }, null, 2));
    })
    .catch((err) => {
      console.error("Reconcile failed:", err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
