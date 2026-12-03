/**
 * @file Supabase Live Mode repository core: auth session, dataset load, Realtime subscription, admin and settings writes.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createLogger } from "../config/logger.ts";
import { validateImportPayload } from "../domain/migration.ts";
import { buildProgressReportMarkdown } from "../domain/reports.ts";
import type { AllowedEmail, AuthSession, DailyQuotesConfig, EmailAutomationSettings, GreetingTemplates, HubDataset, MemberProfile, PermissionMap, ProjectSettings, ReportAutomationSettings, RoleTemplate, RoleType, UserPreferences, WeeklyReportArchive } from "../domain/types.ts";
import type { LoginInput } from "./repository.ts";
import { buildInitialDemoDataset, DEFAULT_USER_PREFS } from "./seedBuilder.ts";
import { fetchAllSupabaseTables, fetchSingleSupabaseTable, supabaseAddWhitelist, supabaseSyncWhitelistUpdate, supabaseUpdateMemberPerms, supabaseUpsertPrefs, unwrapSupabase } from "./supabaseLoader.ts";
import { supabaseSubscribeRealtime } from "./supabaseCollabHelpers.ts";
import type { RealtimeChange } from "./realtimeMerge.ts";

const logger = createLogger("adapters/supabaseRepositoryCore");

/**
 * Build redirect URL for Supabase Auth email links (Magic Link, signup verification, password recovery).
 * @returns Current origin + pathname or full href.
 */
function getAuthRedirectUrl(): string {
  return window.location.origin && window.location.pathname
    ? `${window.location.origin}${window.location.pathname}`
    : window.location.href;
}

/**
 * Translate raw Supabase Auth error messages into clear Traditional Chinese user guidance.
 * @param actionLabel Action prefix (e.g. "Magic Link 寄送失敗").
 * @param email Target user email.
 * @param message Raw Supabase error message.
 * @returns User-friendly Error instance.
 */
function translateAuthError(actionLabel: string, email: string, message: string): Error {
  const lower = message.toLowerCase();
  if (lower.includes("rate limit")) {
    return new Error("寄送次數已達 Supabase 免費版每小時上限（約 2 封），請稍後再試或改用「信箱密碼登入」。");
  }
  if (lower.includes("signups not allowed")) {
    return new Error("目前 Supabase Auth 尚未開啟新帳號註冊（Signups not allowed），請管理員於 Supabase Dashboard 開啟註冊或預先建立帳號。");
  }
  if (lower.includes("database error saving new user")) {
    return new Error(`存取遭拒：${email} 不在啟用中的 Email 白名單內。`);
  }
  return new Error(`${actionLabel}：${message}`);
}

/**
 * Validate password minimum length before calling Supabase Auth.
 * @param password Candidate password.
 */
function assertValidPassword(password: string): void {
  if (password.length < 6) {
    throw new Error("密碼長度至少需 6 個字元。");
  }
}

/**
 * Supabase Live Mode repository core: client, auth session, dataset loading, Realtime, and admin/settings writes.
 * Collaboration feature methods live in the SupabaseRepository subclass.
 */
export abstract class SupabaseRepositoryCore {
  readonly mode = "live" as const;
  protected readonly client: SupabaseClient;
  protected readonly fallbackDefaults: HubDataset;

  /**
   * Create a SupabaseRepository instance from validated env credentials or injected mock client.
   * @param options Supabase URL, anon key, seed fallback baseline, and optional client for tests.
   */
  constructor(options: { readonly url: string; readonly anonKey: string; readonly seed: Record<string, unknown>; readonly client?: SupabaseClient }) {
    this.client = options.client ?? createClient(options.url, options.anonKey);
    this.fallbackDefaults = buildInitialDemoDataset(options.seed);
    logger.info("SupabaseRepository initialized");
  }

  /**
   * Expose underlying Supabase client so Realtime Presence shares the signed-in auth session.
   * @returns Active SupabaseClient instance.
   */
  getClient(): SupabaseClient { return this.client; }

  /**
   * Incrementally refresh a single Realtime-changed table into an existing dataset snapshot.
   * @param table Changed table name.
   * @param current Existing HubDataset in state.
   * @returns Updated HubDataset snapshot.
   */
  async refreshTable(table: string, current: HubDataset): Promise<HubDataset> { return fetchSingleSupabaseTable(this.client, table, current, this.fallbackDefaults); }

  /**
   * Resolve currently authenticated Supabase Auth user against `allowed_emails` & `member_profiles`.
   * @returns Active AuthSession or null.
   */
  async getSession(): Promise<AuthSession | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error || !data.session?.user?.email) return null;
    const email = data.session.user.email.toLowerCase();
    const { data: profile } = await this.client.from("member_profiles").select("*").eq("email", email).maybeSingle();
    return profile && profile.is_active ? { user: profile as MemberProfile, mode: "live", auth_method: "password" } : null;
  }

  /**
   * Sign in, send Magic Link OTP, register a whitelisted account, or request password reset.
   * @param input Login email, optional password, and auth method.
   * @returns Active AuthSession.
   */
  async login(input: LoginInput): Promise<AuthSession> {
    const email = input.email.trim().toLowerCase();
    const redirectTo = getAuthRedirectUrl();
    if (input.method === "magic_link") {
      const { error } = await this.client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
      if (error) throw translateAuthError("Magic Link 寄送失敗", email, error.message);
      throw new Error(`已寄送免密碼登入連結至 ${email}，請查收信箱並點擊連結進入工作區。`);
    }
    if (input.method === "reset_password") {
      const { error } = await this.client.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw translateAuthError("重設密碼信寄送失敗", email, error.message);
      throw new Error(`已寄送重設密碼連結至 ${email}，請查收信箱並點擊連結設定新密碼。`);
    }
    if (input.method === "signup") {
      const password = input.password || "";
      assertValidPassword(password);
      const { data, error } = await this.client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
      if (error) throw translateAuthError("帳號註冊失敗", email, error.message);
      if (!data.session) {
        throw new Error(`已寄送帳號驗證信至 ${email}，請查收信箱並點擊連結完成註冊。`);
      }
      return this.requireActiveWhitelistSession(email);
    }
    const { error } = await this.client.auth.signInWithPassword({ email, password: input.password || "" });
    if (error) throw new Error(`登入失敗：${error.message}`);
    return this.requireActiveWhitelistSession(email);
  }

  /**
   * Verify current Supabase Auth session belongs to an active whitelisted member.
   * @param email Lowercase email for error reporting.
   * @returns Active AuthSession.
   */
  private async requireActiveWhitelistSession(email: string): Promise<AuthSession> {
    const session = await this.getSession();
    if (!session) {
      await this.logout();
      throw new Error(`存取遭拒：${email} 不在啟用中的 Email 白名單內。`);
    }
    return session;
  }

  /**
   * Update the currently authenticated user's password (after recovery link or while signed in).
   * @param newPassword New password (minimum 6 characters).
   */
  async updatePassword(newPassword: string): Promise<void> {
    assertValidPassword(newPassword);
    const { error } = await this.client.auth.updateUser({ password: newPassword });
    if (error) throw new Error(`密碼更新失敗：${error.message}`);
    logger.info("updated user password");
  }

  /**
   * Subscribe to Supabase `PASSWORD_RECOVERY` auth event and initial recovery URL hash.
   * @param onRecovery Callback invoked when password recovery mode is triggered.
   * @returns Unsubscribe cleanup function.
   */
  subscribeAuthRecovery(onRecovery: () => void): () => void {
    if (typeof window !== "undefined" && window.location.hash.includes("type=recovery")) {
      onRecovery();
    }
    const maybeAuth = this.client.auth as unknown as {
      onAuthStateChange?: (cb: (event: string) => void) => { data?: { subscription?: { unsubscribe?: () => void } } };
    };
    const sub = typeof maybeAuth?.onAuthStateChange === "function"
      ? maybeAuth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") onRecovery(); })
      : null;
    return () => sub?.data?.subscription?.unsubscribe?.();
  }

  /**
   * Sign out current Supabase Auth session.
   */
  async logout(): Promise<void> {
    await this.client.auth.signOut();
  }

  /**
   * Load all 15+ Supabase tables into a normalized HubDataset snapshot.
   * @returns Current HubDataset from Supabase PostgreSQL.
   */
  async getDataset(): Promise<HubDataset> {
    return fetchAllSupabaseTables(this.client, this.fallbackDefaults);
  }

  /**
   * Subscribe to Realtime database updates across collaboration tables.
   * @param onChange Callback invoked on remote change events.
   * @returns Cleanup unsubscribe function.
   */
  subscribeChanges(onChange: (table?: string, change?: RealtimeChange) => void): () => void { return supabaseSubscribeRealtime(this.client, onChange); }

  /**
   * Add a whitelisted email & profile in Supabase.
   * @param entry Whitelist entry fields.
   */
  async addWhitelistEntry(entry: Omit<AllowedEmail, "student_id"> & { student_id?: string }): Promise<void> { await supabaseAddWhitelist(this.client, entry); }

  /**
   * Update whitelist entry fields in Supabase.
   * @param email Member email.
   * @param patch Partial whitelist fields.
   */
  async updateWhitelistEntry(email: string, patch: Partial<AllowedEmail>): Promise<void> { await supabaseSyncWhitelistUpdate(this.client, email, patch); }

  /**
   * Update a role template in `role_templates`.
   * @param role Target role.
   * @param permissions Full permission map.
   * @returns Updated RoleTemplate.
   */
  async updateRoleTemplate(role: RoleType, permissions: PermissionMap): Promise<RoleTemplate> { return unwrapSupabase("role_templates.update", await this.client.from("role_templates").update({ permissions }).eq("role", role).select("*").single()) as RoleTemplate; }

  /**
   * Update a member's dynamic 14-permission JSONB column.
   * @param email Member email.
   * @param patch Partial permission toggles.
   */
  async updateMemberPermissions(email: string, patch: Partial<PermissionMap>): Promise<void> { await supabaseUpdateMemberPerms(this.client, email, patch); }

  /**
   * Update `email_automation_settings` singleton row.
   * @param patch Partial settings.
   */
  async updateEmailAutomation(patch: Partial<EmailAutomationSettings>): Promise<void> { unwrapSupabase("email_automation_settings.update", await this.client.from("email_automation_settings").update(patch).eq("id", "singleton")); }

  /**
   * Update `report_automation_settings` singleton row.
   * @param patch Partial report settings.
   */
  async updateReportAutomation(patch: Partial<ReportAutomationSettings>): Promise<void> { unwrapSupabase("report_automation_settings.update", await this.client.from("report_automation_settings").update(patch).eq("id", "singleton")); }

  /**
   * Update `project_settings` singleton row.
   * @param patch Partial project settings.
   */
  async updateProjectSettings(patch: Partial<ProjectSettings>): Promise<void> { unwrapSupabase("project_settings.update", await this.client.from("project_settings").update(patch).eq("id", "singleton")); }

  /**
   * Update greeting templates and daily quotes in `project_settings`.
   * @param greetings Greeting templates.
   * @param quotes Daily quotes config.
   */
  async updateGreetingsAndQuotes(greetings: GreetingTemplates, quotes: DailyQuotesConfig): Promise<void> { unwrapSupabase("project_settings.greetings", await this.client.from("project_settings").update({ greeting_templates: greetings, daily_quotes: quotes }).eq("id", "singleton")); }

  /**
   * Trigger Supabase Edge Function `check-due-reminders` on demand.
   * @param todayDate Optional reference date.
   * @returns Count of queued reminders.
   */
  async runDueReminderScan(todayDate?: string): Promise<number> {
    const { data, error } = await this.client.functions.invoke("check-due-reminders", { body: { todayDate } });
    if (error) throw new Error(`Edge Function 掃描失敗：${error.message}`);
    return Number((data as { count?: number } | null)?.count ?? 0);
  }

  /**
   * Generate and archive a Daily or Weekly progress report into `weekly_reports`.
   * @param reportType Report type.
   * @param todayDate Optional reference date.
   * @returns Created WeeklyReportArchive.
   */
  async generateAndArchiveReport(reportType: "daily" | "weekly", todayDate = new Date().toISOString().slice(0, 10)): Promise<WeeklyReportArchive> {
    const markdown = buildProgressReportMarkdown(await this.getDataset(), reportType, todayDate);
    const res = await this.client.from("weekly_reports").insert({
      report_type: reportType, period_label: `${todayDate} ${reportType === "daily" ? "日報" : "週報"}`, markdown,
    }).select("*").single();
    return unwrapSupabase("weekly_reports.insert", res) as WeeklyReportArchive;
  }

  /**
   * Persist user theme preferences to `user_preferences`.
   * @param patch Partial preference fields.
   * @returns Updated UserPreferences.
   */
  async updateUserPreferences(patch: Partial<UserPreferences>): Promise<UserPreferences> {
    const session = await this.getSession();
    if (!session?.user.email) return { ...DEFAULT_USER_PREFS, ...patch };
    return supabaseUpsertPrefs(this.client, session.user.email, DEFAULT_USER_PREFS, patch);
  }

  /**
   * Export full Live dataset snapshot as JSON backup.
   * @returns Formatted JSON string.
   */
  async exportDatasetJson(): Promise<string> {
    return JSON.stringify(await this.getDataset(), null, 2);
  }

  /**
   * Validate JSON backup payload in Live Mode.
   * @param jsonText Uploaded JSON string.
   * @returns Current dataset after validation.
   */
  async importDatasetJson(jsonText: string): Promise<HubDataset> {
    validateImportPayload(jsonText);
    logger.warn("Live Mode import validated; please apply bulk imports via Supabase SQL to preserve audit integrity");
    return this.getDataset();
  }

  /**
   * Live Mode never wipes production database tables.
   * @returns Never returns normally.
   */
  async resetDemoDataset(): Promise<HubDataset> {
    throw new Error("Live Mode 保護機制：線上資料庫禁止一鍵重置。");
  }
}
