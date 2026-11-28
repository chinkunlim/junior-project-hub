/**
 * @file Parallel Supabase table loader and admin mutation helpers used by SupabaseRepository.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveRolePermissions } from "../domain/permissions.ts";
import type {
  AllowedEmail,
  Announcement,
  Discussion,
  EmailAutomationSettings,
  HubDataset,
  MeetingNote,
  MemberProfile,
  PermissionMap,
  Phase,
  ProjectSettings,
  ReportAutomationSettings,
  ResourceAnnotation,
  ResourceItem,
  RoleTemplate,
  ScheduleEvent,
  Task,
  TaskComment,
  UserPreferences,
  WeeklyReportArchive,
} from "../domain/types.ts";

/**
 * Unwrap a Supabase query response, throwing explicit error message on failure.
 * @param label Query label.
 * @param result Supabase query result object.
 * @returns Non-null data value.
 */
export function unwrapSupabase<T>(
  label: string,
  result: { data: T | null; error: { message: string } | null },
): T {
  if (result.error) throw new Error(`資料庫操作失敗 (${label}): ${result.error.message}`);
  return result.data as T;
}

/**
 * Assemble nested Phase objects from raw `phases` and `phase_checklists` rows.
 * @param phaseRows Raw rows from `phases` table.
 * @param checkRows Raw rows from `phase_checklists` table.
 * @returns Typed Phase array.
 */
function buildPhasesFromRows(
  phaseRows: Array<Record<string, unknown>>,
  checkRows: Array<Record<string, unknown>>,
): Phase[] {
  return [...phaseRows]
    .sort((a, b) => Number(a.order_index || 1) - Number(b.order_index || 1))
    .map((p) => ({
      id: String(p.id), order: Number(p.order_index || 1), title: String(p.title),
      start_date: String(p.start_date), end_date: String(p.end_date),
      deliverables: (p.deliverables as string[]) ?? [], blocked: Boolean(p.blocked),
      blocked_reason: String(p.blocked_reason || ""),
      started_early: Boolean(p.started_early),
      started_by: p.started_by ? String(p.started_by) : null,
      started_at: p.started_at ? String(p.started_at) : null,
      advisor_review_status: (p.advisor_review_status as Phase["advisor_review_status"]) ?? "pending",
      advisor_review_note: String(p.advisor_review_note || ""),
      checklist: checkRows
        .filter((c) => c.phase_id === p.id)
        .sort((a, b) => Number(a.order_index ?? 0) - Number(b.order_index ?? 0)) as unknown as Phase["checklist"],
    }));
}

/**
 * Build email-keyed UserPreferences lookup map from `user_preferences` rows.
 * @param rows Raw rows from `user_preferences`.
 * @returns Record mapping email -> UserPreferences.
 */
function buildPrefsMap(rows: Array<{ email: string; preferences: UserPreferences }>): Record<string, UserPreferences> {
  const map: Record<string, UserPreferences> = {};
  for (const row of rows) map[row.email] = row.preferences;
  return map;
}

/**
 * Execute parallel Supabase SELECT queries for all 19 dataset resources.
 * @param client Authenticated SupabaseClient.
 * @returns Raw query results tuple.
 */
function queryAllTables(client: SupabaseClient) {
  return Promise.all([
    client.from("project_settings").select("*").limit(1).maybeSingle(),
    client.from("allowed_emails").select("*").order("email"),
    client.from("member_profiles").select("*").order("email"),
    client.from("role_templates").select("*"),
    client.from("phases").select("*").order("order_index"),
    client.from("phase_checklists").select("*"),
    client.from("tasks").select("*").order("created_at", { ascending: false }),
    client.from("task_comments").select("*").order("created_at"),
    client.from("discussions").select("*").order("created_at", { ascending: false }),
    client.from("schedule_events").select("*").order("start_at"),
    client.from("meeting_notes").select("*").order("meeting_date", { ascending: false }),
    client.from("announcements").select("*").order("created_at", { ascending: false }),
    client.from("resources").select("*").order("updated_at", { ascending: false }),
    client.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200),
    client.from("email_automation_settings").select("*").limit(1).maybeSingle(),
    client.from("report_automation_settings").select("*").limit(1).maybeSingle(),
    client.from("email_outbox").select("*").order("created_at", { ascending: false }).limit(100),
    client.from("weekly_reports").select("*").order("created_at", { ascending: false }).limit(30),
    client.from("user_preferences").select("*"),
    client.from("resource_annotations").select("*").order("page_number").order("created_at"),
  ]);
}

/**
 * Fetch and assemble all 15+ Supabase tables in parallel into a normalized HubDataset.
 * @param client Authenticated SupabaseClient instance.
 * @param defaults Fallback baseline dataset for empty singleton settings.
 * @returns Complete HubDataset snapshot.
 */
export async function fetchAllSupabaseTables(client: SupabaseClient, defaults: HubDataset): Promise<HubDataset> {
  const [s, a, mp, rt, ph, chk, tk, cm, ds, ev, mn, an, rs, au, ea, ra, ob, wr, pf, ann] = await queryAllTables(client);
  return {
    schema_version: 1,
    project_settings: (s.data as ProjectSettings | null) ?? defaults.project_settings,
    allowed_emails: (a.data as AllowedEmail[] | null) ?? [],
    member_profiles: (mp.data as MemberProfile[] | null) ?? [],
    role_templates: (rt.data as RoleTemplate[] | null) ?? [...defaults.role_templates],
    phases: buildPhasesFromRows((ph.data ?? []) as Array<Record<string, unknown>>, (chk.data ?? []) as Array<Record<string, unknown>>),
    tasks: (tk.data as Task[] | null) ?? [], task_comments: (cm.data as TaskComment[] | null) ?? [],
    discussions: (ds.data as Discussion[] | null) ?? [], schedule_events: (ev.data as ScheduleEvent[] | null) ?? [],
    meeting_notes: (mn.data as MeetingNote[] | null) ?? [], announcements: (an.data as Announcement[] | null) ?? [],
    resources: (rs.data as ResourceItem[] | null) ?? [],
    resource_annotations: (ann.data as ResourceAnnotation[] | null) ?? [],
    audit_logs: unwrapSupabase("audit_logs", au) as HubDataset["audit_logs"],
    email_automation_settings: (ea.data as EmailAutomationSettings | null) ?? defaults.email_automation_settings,
    report_automation_settings: (ra.data as ReportAutomationSettings | null) ?? defaults.report_automation_settings,
    email_outbox: (ob.data as HubDataset["email_outbox"] | null) ?? [],
    weekly_reports: (wr.data as WeeklyReportArchive[] | null) ?? [],
    user_preferences: buildPrefsMap((pf.data ?? []) as Array<{ email: string; preferences: UserPreferences }>),
  };
}

/**
 * Fetch and merge a single changed Realtime table into an existing HubDataset snapshot.
 * @param client Authenticated SupabaseClient instance.
 * @param table Changed table name emitted by Realtime.
 * @param current Current HubDataset snapshot in UI state.
 * @param defaults Fallback defaults if full refresh is needed.
 * @returns Updated HubDataset with only the changed collection replaced.
 */
export async function fetchSingleSupabaseTable(
  client: SupabaseClient,
  table: string,
  current: HubDataset,
  defaults: HubDataset,
): Promise<HubDataset> {
  // Refs: ISSUE-002 — incremental single-table refresh instead of re-querying all 19 tables per event.
  // Also refreshes audit_logs & auto-started phases alongside the changed collection.
  const auditRes = client.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200);
  if (table === "tasks") {
    const [tk, ph, chk, au] = await Promise.all([client.from("tasks").select("*").order("created_at", { ascending: false }), client.from("phases").select("*").order("order_index"), client.from("phase_checklists").select("*"), auditRes]);
    return { ...current, tasks: (tk.data as Task[] | null) ?? current.tasks, phases: buildPhasesFromRows((ph.data ?? []) as Array<Record<string, unknown>>, (chk.data ?? []) as Array<Record<string, unknown>>), audit_logs: (au.data as HubDataset["audit_logs"] | null) ?? current.audit_logs };
  }
  if (table === "task_comments") {
    const [cm, au] = await Promise.all([client.from("task_comments").select("*").order("created_at"), auditRes]);
    return { ...current, task_comments: (cm.data as TaskComment[] | null) ?? current.task_comments, audit_logs: (au.data as HubDataset["audit_logs"] | null) ?? current.audit_logs };
  }
  if (table === "discussions") {
    const [ds, au] = await Promise.all([client.from("discussions").select("*").order("created_at", { ascending: false }), auditRes]);
    return { ...current, discussions: (ds.data as Discussion[] | null) ?? current.discussions, audit_logs: (au.data as HubDataset["audit_logs"] | null) ?? current.audit_logs };
  }
  if (table === "announcements") {
    const [an, au] = await Promise.all([client.from("announcements").select("*").order("created_at", { ascending: false }), auditRes]);
    return { ...current, announcements: (an.data as Announcement[] | null) ?? current.announcements, audit_logs: (au.data as HubDataset["audit_logs"] | null) ?? current.audit_logs };
  }
  if (table === "phases") {
    const [ph, chk, au] = await Promise.all([client.from("phases").select("*").order("order_index"), client.from("phase_checklists").select("*"), auditRes]);
    return { ...current, phases: buildPhasesFromRows((ph.data ?? []) as Array<Record<string, unknown>>, (chk.data ?? []) as Array<Record<string, unknown>>), audit_logs: (au.data as HubDataset["audit_logs"] | null) ?? current.audit_logs };
  }
  if (table === "resource_annotations") {
    const ann = await client.from("resource_annotations").select("*").order("page_number").order("created_at");
    return { ...current, resource_annotations: (ann.data as ResourceAnnotation[] | null) ?? current.resource_annotations };
  }
  return fetchAllSupabaseTables(client, defaults);
}

/**
 * Insert a new whitelist email and corresponding member profile row in Supabase.
 * @param client Authenticated SupabaseClient.
 * @param entry Whitelist entry fields.
 */
export async function supabaseAddWhitelist(
  client: SupabaseClient,
  entry: Omit<AllowedEmail, "student_id"> & { student_id?: string },
): Promise<void> {
  const templates = unwrapSupabase("role_templates", await client.from("role_templates").select("*")) as RoleTemplate[];
  unwrapSupabase("allowed_emails.insert", await client.from("allowed_emails").insert({ ...entry, student_id: entry.student_id ?? "" }));
  unwrapSupabase("member_profiles.upsert", await client.from("member_profiles").upsert({
    email: entry.email.toLowerCase(), display_name: entry.display_name, nickname: entry.nickname,
    role: entry.default_role, responsibility: entry.responsibility, is_active: entry.is_active,
    permissions: resolveRolePermissions(entry.default_role, templates),
  }));
}

/**
 * Update dynamic 14-permission JSONB column on a member profile in Supabase.
 * @param client Authenticated SupabaseClient.
 * @param email Member email.
 * @param patch Partial permission toggles.
 */
export async function supabaseUpdateMemberPerms(
  client: SupabaseClient,
  email: string,
  patch: Partial<PermissionMap>,
): Promise<void> {
  const cur = unwrapSupabase("member_profiles.get", await client.from("member_profiles").select("permissions").eq("email", email).single()) as { permissions: PermissionMap };
  unwrapSupabase("member_profiles.perms", await client.from("member_profiles").update({ permissions: { ...cur.permissions, ...patch } }).eq("email", email));
}

/**
 * Upsert user theme preferences in Supabase `user_preferences`.
 * @param client Authenticated SupabaseClient.
 * @param email Member email.
 * @param defaults Default preferences fallback.
 * @param patch Partial preference update.
 * @returns Merged UserPreferences.
 */
export async function supabaseUpsertPrefs(
  client: SupabaseClient,
  email: string,
  defaults: UserPreferences,
  patch: Partial<UserPreferences>,
): Promise<UserPreferences> {
  const { data } = await client.from("user_preferences").select("preferences").eq("email", email).maybeSingle();
  const merged: UserPreferences = { ...defaults, ...((data?.preferences as UserPreferences) ?? {}), ...patch };
  unwrapSupabase("user_preferences.upsert", await client.from("user_preferences").upsert({ email, preferences: merged }));
  return merged;
}

/**
 * Toggle a phase checklist item and auto-start future phases when a checklist item is checked.
 * @param client Authenticated SupabaseClient.
 * @param displayName Active member display name.
 * @param phaseId Phase ID.
 * @param itemId Checklist item ID.
 */
export async function supabaseTogglePhaseChecklist(
  client: SupabaseClient,
  displayName: string | null,
  phaseId: string,
  itemId: string,
): Promise<void> {
  const cur = unwrapSupabase("phase_checklists.get", await client.from("phase_checklists").select("*").eq("id", itemId).single()) as { completed: boolean };
  const nextDone = !cur.completed;
  const today = new Date().toISOString().slice(0, 10);
  unwrapSupabase("phase_checklists.update", await client.from("phase_checklists").update({
    completed: nextDone, completed_by: nextDone ? displayName : null, completed_at: nextDone ? today : null,
  }).eq("id", itemId));
  if (!nextDone) return;
  const { data: phaseRow } = await client.from("phases").select("start_date,started_early").eq("id", phaseId).maybeSingle();
  const typed = phaseRow as { start_date?: string; started_early?: boolean } | null;
  if (typed?.start_date && typed.start_date > today && !typed.started_early) {
    unwrapSupabase("phases.early_auto", await client.from("phases").update({
      started_early: true, started_by: displayName, started_at: today,
    }).eq("id", phaseId));
  }
}

/**
 * Mark or revert early execution on a future phase in Supabase `phases`.
 * @param client Authenticated SupabaseClient.
 * @param displayName Active member display name.
 * @param phaseId Target phase ID.
 * @param started True to mark early-started, false to revert.
 */
export async function supabaseTogglePhaseEarlyStart(
  client: SupabaseClient,
  displayName: string | null,
  phaseId: string,
  started: boolean,
): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  unwrapSupabase("phases.early_start", await client.from("phases").update({
    started_early: started,
    started_by: started ? displayName : null,
    started_at: started ? today : null,
  }).eq("id", phaseId));
}

/**
 * Bidirectional sync: auto-start a linked future phase when a task begins active progress in Supabase.
 * @param client Authenticated SupabaseClient.
 * @param phaseId Linked phase ID or null.
 * @param status Task status after mutation.
 * @param displayName Actor display name.
 */
export async function supabaseMaybeAutoStartPhase(
  client: SupabaseClient,
  phaseId: string | null | undefined,
  status: string | undefined,
  displayName: string | null,
): Promise<void> {
  if (!phaseId || !status || status === "todo") return;
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await client.from("phases").select("start_date,started_early").eq("id", phaseId).maybeSingle();
  const typed = data as { start_date?: string; started_early?: boolean } | null;
  if (typed?.start_date && typed.start_date > today && !typed.started_early) {
    await supabaseTogglePhaseEarlyStart(client, displayName, phaseId, true);
  }
}

/**
 * Archive (soft-delete) a record in Supabase by stamping archived_at and archived_by without deleting the row.
 * @param client Authenticated SupabaseClient.
 * @param table Target table name (`tasks` | `announcements` | `resources`).
 * @param id Record identifier.
 * @param actorEmail Actor email performing the archive.
 */
export async function supabaseArchiveRow(
  client: SupabaseClient,
  table: "tasks" | "announcements" | "resources",
  id: string,
  actorEmail: string,
): Promise<void> {
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { archived_at: now, archived_by: actorEmail };
  if (table === "announcements") patch.is_pinned = false;
  unwrapSupabase(`${table}.archive`, await client.from(table).update(patch).eq("id", id));
}

/**
 * Update schedule event feedback and bidirectionally sync linked meeting notes in Supabase.
 * @param client Authenticated SupabaseClient.
 * @param eventId Target ScheduleEvent ID.
 * @param feedback Advisor feedback text.
 */
export async function supabaseSyncEventFeedback(
  client: SupabaseClient,
  eventId: string,
  feedback: string,
): Promise<void> {
  unwrapSupabase("schedule_events.feedback", await client.from("schedule_events").update({ feedback }).eq("id", eventId));
  unwrapSupabase("meeting_notes.feedback_sync", await client.from("meeting_notes").update({ advisor_feedback: feedback }).eq("related_event_id", eventId));
}

/**
 * Update whitelist entry in `allowed_emails` and bidirectionally sync fields & role permissions to `member_profiles`.
 * @param client Authenticated SupabaseClient.
 * @param email Member email address.
 * @param patch Partial whitelist fields.
 */
export async function supabaseSyncWhitelistUpdate(
  client: SupabaseClient,
  email: string,
  patch: Partial<AllowedEmail>,
): Promise<void> {
  unwrapSupabase("allowed_emails.update", await client.from("allowed_emails").update(patch).eq("email", email));
  const profilePatch: Record<string, unknown> = {};
  if (patch.is_active !== undefined) profilePatch.is_active = patch.is_active;
  if (patch.display_name !== undefined) profilePatch.display_name = patch.display_name;
  if (patch.nickname !== undefined) profilePatch.nickname = patch.nickname;
  if (patch.responsibility !== undefined) profilePatch.responsibility = patch.responsibility;
  if (patch.default_role !== undefined) {
    profilePatch.role = patch.default_role;
    const templates = unwrapSupabase("role_templates", await client.from("role_templates").select("*")) as RoleTemplate[];
    profilePatch.permissions = resolveRolePermissions(patch.default_role, templates);
  }
  if (Object.keys(profilePatch).length > 0) {
    unwrapSupabase("member_profiles.sync", await client.from("member_profiles").update(profilePatch).eq("email", email));
  }
}
