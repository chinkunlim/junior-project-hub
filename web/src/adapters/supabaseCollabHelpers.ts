/**
 * @file Supabase helper operations for archive restoration, read acknowledgements, advisor reviews, and Realtime subscriptions.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { unwrapSupabase } from "./supabaseLoader.ts";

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
  unwrapSupabase(`${entity}.review`, await client.from(entity).update({
    advisor_review_status: status,
    advisor_review_note: note.trim(),
  }).eq("id", id));
}

/**
 * Subscribe to Supabase Realtime PostgreSQL change notifications across key collaboration tables.
 * @param client SupabaseClient instance.
 * @param onChange Callback fired whenever remote changes arrive.
 * @returns Cleanup function removing the channel subscription.
 */
export function supabaseSubscribeRealtime(client: SupabaseClient, onChange: () => void): () => void {
  const maybeClient = client as unknown as {
    channel?: (name: string) => { on: (evt: string, cfg: Record<string, string>, cb: () => void) => unknown; subscribe: () => unknown };
    removeChannel?: (ch: unknown) => void;
  };
  if (typeof maybeClient.channel !== "function") return () => {};
  const ch = maybeClient.channel("jph-collab-live");
  const cfg = { event: "*", schema: "public" };
  ch.on("postgres_changes", { ...cfg, table: "tasks" }, onChange);
  ch.on("postgres_changes", { ...cfg, table: "task_comments" }, onChange);
  ch.on("postgres_changes", { ...cfg, table: "discussions" }, onChange);
  ch.on("postgres_changes", { ...cfg, table: "announcements" }, onChange);
  ch.on("postgres_changes", { ...cfg, table: "phases" }, onChange);
  ch.subscribe();
  return () => maybeClient.removeChannel?.(ch);
}
