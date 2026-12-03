/**
 * @file Supabase helper operations for archive restoration, read acknowledgements, advisor reviews, and Realtime subscriptions.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PublishBundlePayload, PublishBundleResult } from "../domain/publishBundle.ts";
import { computeWorkReconcilePlan, normalizeWorkTitle } from "../domain/workSync.ts";
import type { HubDataset, Task } from "../domain/types.ts";
import { unwrapSupabase } from "./supabaseLoader.ts";
import { REALTIME_TABLES, type RealtimeChange } from "./realtimeMerge.ts";

/**
 * Update a task row in Supabase with optional `expected_updated_at` optimistic concurrency guard.
 * @param client Authenticated SupabaseClient.
 * @param taskId Target task ID.
 * @param patch Partial task fields including optional `expected_updated_at`.
 * @returns Updated Task record.
 */
export async function supabaseUpdateTaskWithLock(
  client: SupabaseClient,
  taskId: string,
  patch: Partial<Task>,
): Promise<Task> {
  // Refs: ISSUE-001 — enforce optimistic lock when expected_updated_at is provided.
  const { expected_updated_at, ...cleanPatch } = patch;
  let query = client
    .from("tasks")
    .update({ ...cleanPatch, updated_at: new Date().toISOString() })
    .eq("id", taskId);
  if (expected_updated_at) query = query.eq("updated_at", expected_updated_at);
  const rows = unwrapSupabase("tasks.update", await query.select("*")) as Task[] | Task | null;
  const updated = Array.isArray(rows) ? rows[0] : rows;
  if (!updated) throw new Error("此任務剛被其他組員修改，請重新載入後再儲存（樂觀鎖衝突）。");
  return updated;
}

/**
 * Restore an archived record in Supabase by clearing `archived_at` and `archived_by`.
 * @param client Authenticated SupabaseClient.
 * @param entity Target table (`tasks` | `announcements` | `resources`).
 * @param id Record ID.
 */
export async function supabaseRestoreArchivedRow(
  client: SupabaseClient,
  entity: "tasks" | "announcements" | "resources",
  id: string,
): Promise<void> {
  unwrapSupabase(`${entity}.restore`, await client.from(entity).update({ archived_at: null, archived_by: null }).eq("id", id));
}

/**
 * Idempotently append actor email into `acknowledged_by` array in Supabase.
 * @param client Authenticated SupabaseClient.
 * @param entity Target table (`announcements` | `meeting_notes`).
 * @param id Record ID.
 * @param email Signed-in member email.
 */
export async function supabaseAcknowledgeItem(
  client: SupabaseClient,
  entity: "announcements" | "meeting_notes",
  id: string,
  email: string,
): Promise<void> {
  // Refs: ISSUE-001 — prefer SECURITY DEFINER RPC when running against real Supabase client.
  const maybeRpc = client as unknown as { rpc?: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };
  if (typeof maybeRpc.rpc === "function") {
    unwrapSupabase(`${entity}.ack_rpc`, await maybeRpc.rpc("acknowledge_item", { p_entity: entity, p_id: id }));
    return;
  }
  const row = unwrapSupabase(`${entity}.ack_get`, await client.from(entity).select("acknowledged_by").eq("id", id).maybeSingle()) as { acknowledged_by?: string[] } | null;
  const prev = row?.acknowledged_by ?? [];
  if (prev.includes(email)) return;
  unwrapSupabase(`${entity}.ack_update`, await client.from(entity).update({ acknowledged_by: [...prev, email] }).eq("id", id));
}

/**
 * Persist advisor/admin review status and note on `phases` or `meeting_notes`.
 * @param client Authenticated SupabaseClient.
 * @param entity Target table (`phases` | `meeting_notes`).
 * @param id Record ID.
 * @param status Review verdict.
 * @param note Review feedback text.
 */
export async function supabaseSubmitAdvisorReview(
  client: SupabaseClient,
  entity: "phases" | "meeting_notes",
  id: string,
  status: "approved" | "changes_requested",
  note: string,
): Promise<void> {
  // Refs: ISSUE-001 — prefer SECURITY DEFINER RPC so advisor role can save review regardless of narrow table RLS.
  const maybeRpc = client as unknown as { rpc?: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };
  if (typeof maybeRpc.rpc === "function") {
    unwrapSupabase(`${entity}.review_rpc`, await maybeRpc.rpc("submit_advisor_review", { p_entity: entity, p_id: id, p_status: status, p_note: note.trim() }));
    return;
  }
  unwrapSupabase(`${entity}.review`, await client.from(entity).update({
    advisor_review_status: status,
    advisor_review_note: note.trim(),
  }).eq("id", id));
}

/** Raw Supabase `postgres_changes` callback payload (subset we use). */
interface RealtimePayload {
  readonly eventType?: string;
  readonly new?: Record<string, unknown>;
  readonly old?: Record<string, unknown>;
}

/**
 * Normalize a raw Realtime payload into a RealtimeChange.
 * @param table Subscribed table name.
 * @param payload Raw callback payload (may be missing in mocks).
 * @returns RealtimeChange, or undefined when the event type is unknown.
 */
function toRealtimeChange(table: string, payload: RealtimePayload | undefined): RealtimeChange | undefined {
  const evt = payload?.eventType;
  if (evt !== "INSERT" && evt !== "UPDATE" && evt !== "DELETE") return undefined;
  return { table, eventType: evt, new: payload?.new ?? {}, old: payload?.old ?? {} };
}

/**
 * Subscribe to Supabase Realtime PostgreSQL change notifications across key collaboration tables.
 * @param client SupabaseClient instance.
 * @param onChange Callback fired whenever remote changes arrive.
 * Receives changed table name when available.
 * @returns Cleanup function removing the channel subscription.
 */
export function supabaseSubscribeRealtime(client: SupabaseClient, onChange: (table?: string, change?: RealtimeChange) => void): () => void {
  const maybeClient = client as unknown as {
    channel?: (name: string) => { on: (evt: string, cfg: Record<string, string>, cb: (payload: RealtimePayload) => void) => unknown; subscribe: () => unknown };
    removeChannel?: (ch: unknown) => void;
    auth?: { onAuthStateChange?: (cb: (event: string) => void) => { data?: { subscription?: { unsubscribe?: () => void } } } };
  };
  const authSub = typeof maybeClient.auth?.onAuthStateChange === "function"
    ? maybeClient.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "TOKEN_REFRESHED") {
          onChange();
        }
      })
    : null;
  if (typeof maybeClient.channel !== "function") {
    return () => authSub?.data?.subscription?.unsubscribe?.();
  }
  const ch = maybeClient.channel("jph-collab-live");
  const cfg = { event: "*", schema: "public" };
  // Refs: ISSUE-002 — emit table name + row payload so LiveSync can merge the row (or refetch just that table).
  for (const tbl of REALTIME_TABLES) {
    ch.on("postgres_changes", { ...cfg, table: tbl }, (payload) => onChange(tbl, toRealtimeChange(tbl, payload)));
  }
  ch.subscribe();
  return () => {
    authSub?.data?.subscription?.unsubscribe?.();
    maybeClient.removeChannel?.(ch);
  };
}

/**
 * Update start and end dates on a project phase in Supabase.
 * @param client Authenticated SupabaseClient.
 * @param phaseId Phase ID.
 * @param startDate YYYY-MM-DD start date.
 * @param endDate YYYY-MM-DD end date.
 */
export async function supabaseUpdatePhaseDates(
  client: SupabaseClient,
  phaseId: string,
  startDate: string,
  endDate: string,
): Promise<void> {
  if (!startDate || !endDate || startDate > endDate) throw new Error("日期範圍錯誤：開始日不得晚於結束日。");
  unwrapSupabase("phases.dates", await client.from("phases").update({ start_date: startDate, end_date: endDate }).eq("id", phaseId));
}

/**
 * Persist all entities in an AI publish bundle via authenticated Supabase client.
 * @param client Authenticated SupabaseClient.
 * @param actorEmail Signed-in actor email.
 * @param actorName Signed-in actor display name.
 * @param bundle Validated PublishBundlePayload.
 * @returns Inserted counts summary.
 */
export async function supabaseImportPublishBundle(
  client: SupabaseClient,
  actorEmail: string,
  actorName: string,
  bundle: PublishBundlePayload,
): Promise<PublishBundleResult> {
  const maybeRpc = client as unknown as { rpc?: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };
  if (typeof maybeRpc.rpc === "function") {
    return unwrapSupabase("bundle.import_rpc", await maybeRpc.rpc("import_publish_bundle", { p_payload: bundle })) as PublishBundleResult;
  }
  const createdTasks: string[] = [];
  const createdAnns: string[] = [];
  const createdRes: string[] = [];
  for (const a of bundle.announcements) { const row = unwrapSupabase("bundle.ann", await client.from("announcements").insert({ ...a, author_email: actorEmail, author_name: actorName }).select("id").single()) as { id?: string } | null; if (row?.id) createdAnns.push(row.id); }
  for (const m of bundle.meeting_notes) unwrapSupabase("bundle.meet", await client.from("meeting_notes").insert({ ...m, created_by: actorEmail }));
  for (const t of bundle.tasks) { const row = unwrapSupabase("bundle.task", await client.from("tasks").insert({ ...t, status: "todo", created_by: actorEmail }).select("id").single()) as { id?: string } | null; if (row?.id) createdTasks.push(row.id); }
  for (const p of bundle.phase_updates) { const { phase_id, ...patch } = p; unwrapSupabase("bundle.phase", await client.from("phases").update(patch).eq("id", phase_id)); }
  for (const d of bundle.discussions) unwrapSupabase("bundle.disc", await client.from("discussions").insert({ ...d, author_email: actorEmail, status: "open", replies: [], converted_task_ids: [] }));
  for (const r of bundle.resources) { const row = unwrapSupabase("bundle.res", await client.from("resources").insert({ ...r, source: "manual", added_by: actorEmail }).select("id").single()) as { id?: string } | null; if (row?.id) createdRes.push(row.id); }
  for (const ev of bundle.schedule_events) unwrapSupabase("bundle.evt", await client.from("schedule_events").insert({ ...ev, status: "upcoming", feedback: "", checklist: [] }));
  await client.from("audit_logs").insert({ actor_email: actorEmail, actor_name: actorName, module: "bundle", action: "create", target_id: bundle.bundle_title, target_title: bundle.bundle_title, summary: `${actorName} 匯入 AI 批次發佈包「${bundle.bundle_title}」` });
  return { bundle_title: bundle.bundle_title, announcements: bundle.announcements.length, meeting_notes: bundle.meeting_notes.length, tasks: bundle.tasks.length, phase_updates: bundle.phase_updates.length, discussions: bundle.discussions.length, resources: bundle.resources.length, schedule_events: bundle.schedule_events.length, created_ids: { tasks: createdTasks, announcements: createdAnns, resources: createdRes } };
}

/**
 * Sync matching phase checklist rows in Supabase when a task's status or phase changes.
 * @param client Authenticated SupabaseClient.
 * @param task Updated task record.
 * @param actorName Display name of actor for `completed_by` stamping.
 */
export async function supabaseSyncChecklistsFromTask(
  client: SupabaseClient,
  task: Task,
  actorName: string | null,
): Promise<void> {
  if (!task.phase_id || task.archived_at) return;
  const { data: chkRows } = await client.from("phase_checklists").select("*").eq("phase_id", task.phase_id);
  const targetDone = task.status === "done";
  const taskKey = normalizeWorkTitle(task.title);
  const today = new Date().toISOString().slice(0, 10);
  for (const row of (Array.isArray(chkRows) ? chkRows : []) as { id: string; title: string; completed: boolean }[]) {
    if (normalizeWorkTitle(row.title) === taskKey && row.completed !== targetDone) {
      await client.from("phase_checklists").update({
        completed: targetDone,
        completed_by: targetDone ? actorName : null,
        completed_at: targetDone ? today : null,
      }).eq("id", row.id);
    }
  }
}

/**
 * Scan and persist missing cross-entity linkages in Supabase across tasks, meetings, discussions, and phase checklists.
 * @param client Authenticated SupabaseClient.
 * @param dataset Current HubDataset snapshot.
 * @param actorName Display name of actor for `completed_by` stamping.
 * @returns Counts of patched meetings, discussions, and phase checklists.
 */
export async function supabaseReconcileWorkLinks(
  client: SupabaseClient,
  dataset: Pick<HubDataset, "tasks" | "phases" | "meeting_notes" | "discussions">,
  actorName: string | null,
): Promise<{ readonly meetings: number; readonly discussions: number; readonly checklists: number }> {
  const plan = computeWorkReconcilePlan(dataset);
  const today = new Date().toISOString().slice(0, 10);
  for (const mp of plan.meetingPatches) {
    unwrapSupabase("meeting_notes.reconcile", await client.from("meeting_notes").update({ action_items: mp.nextActionItems }).eq("id", mp.meetingId));
  }
  for (const dp of plan.discussionPatches) {
    unwrapSupabase("discussions.reconcile", await client.from("discussions").update({ converted_task_ids: dp.nextConvertedTaskIds }).eq("id", dp.discussionId));
  }
  for (const cp of plan.checklistPatches) {
    unwrapSupabase("phase_checklists.reconcile", await client.from("phase_checklists").update({
      completed: cp.nextCompleted,
      completed_by: cp.nextCompleted ? actorName : null,
      completed_at: cp.nextCompleted ? today : null,
    }).eq("id", cp.itemId));
  }
  return {
    meetings: plan.meetingPatches.length,
    discussions: plan.discussionPatches.length,
    checklists: plan.checklistPatches.length,
  };
}
