/**
 * @file Supabase helper operations for archive restoration, read acknowledgements, advisor reviews, and Realtime subscriptions.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Task } from "../domain/types.ts";
import { unwrapSupabase } from "./supabaseLoader.ts";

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

/**
 * Subscribe to Supabase Realtime PostgreSQL change notifications across key collaboration tables.
 * @param client SupabaseClient instance.
 * @param onChange Callback fired whenever remote changes arrive.
 * Receives changed table name when available.
 * @returns Cleanup function removing the channel subscription.
 */
export function supabaseSubscribeRealtime(client: SupabaseClient, onChange: (table?: string) => void): () => void {
  const maybeClient = client as unknown as {
    channel?: (name: string) => { on: (evt: string, cfg: Record<string, string>, cb: () => void) => unknown; subscribe: () => unknown };
    removeChannel?: (ch: unknown) => void;
  };
  if (typeof maybeClient.channel !== "function") return () => {};
  const ch = maybeClient.channel("jph-collab-live");
  const cfg = { event: "*", schema: "public" };
  // Refs: ISSUE-002 — emit table name so LiveSync can refetch just the changed collection.
  for (const tbl of ["tasks", "task_comments", "discussions", "announcements", "phases"]) {
    ch.on("postgres_changes", { ...cfg, table: tbl }, () => onChange(tbl));
  }
  ch.subscribe();
  return () => maybeClient.removeChannel?.(ch);
}
