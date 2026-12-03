/**
 * @file Demo Mode repository core: localStorage persistence, migration, session and cross-tab change subscription.
 */
import { createLogger } from "../config/logger.ts";
import { CURRENT_SCHEMA_VERSION, migrateHubDataset } from "../domain/migration.ts";
import type { AuthSession, HubDataset, MemberProfile } from "../domain/types.ts";
import { applyWhitelistLogin } from "./demoAdminActions.ts";
import type { LoginInput, StorageLike } from "./repository.ts";
import { buildInitialDemoDataset } from "./seedBuilder.ts";

const logger = createLogger("adapters/demoRepositoryCore");
const DATA_KEY = "jph_demo_data_v1";
const SESSION_KEY = "jph_demo_session_v1";

/**
 * Resolve browser localStorage safely when running in Node tests vs browser.
 * @param override Optional injected storage implementation.
 * @returns StorageLike implementation.
 */
function resolveStorage(override?: StorageLike): StorageLike {
  if (override) return override;
  if (typeof localStorage !== "undefined") return localStorage;
  const mem = new Map<string, string>();
  return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };
}

/**
 * Demo Mode repository core: versioned localStorage persistence, schema migration, session and actor lookup.
 * Feature methods live in the DemoRepository subclass.
 */
export abstract class DemoRepositoryCore {
  readonly mode = "demo" as const;
  protected readonly storage: StorageLike;
  protected readonly defaults: HubDataset;
  protected dataset: HubDataset;
  protected currentUserEmail: string | null;
  protected authMethod: AuthSession["auth_method"];

  /**
   * Initialize DemoRepository from storage (migrating older schemas non-destructively).
   * @param options Seed JSON payload and optional StorageLike instance for tests.
   */
  constructor(options: { readonly seed: Record<string, unknown>; readonly storage?: StorageLike }) {
    this.storage = resolveStorage(options.storage);
    this.defaults = buildInitialDemoDataset(options.seed);
    this.dataset = this.loadOrInitDataset();
    this.currentUserEmail = this.storage.getItem(SESSION_KEY);
    this.authMethod = "demo_switch";
    logger.info("DemoRepository initialized");
  }

  /**
   * Load persisted Demo dataset from storage and apply non-destructive schema migration.
   * @returns Migrated HubDataset.
   */
  protected loadOrInitDataset(): HubDataset {
    const raw = this.storage.getItem(DATA_KEY);
    if (!raw) {
      this.storage.setItem(DATA_KEY, JSON.stringify(this.defaults));
      return this.defaults;
    }
    try {
      const migrated = migrateHubDataset(JSON.parse(raw) as unknown, this.defaults);
      if (migrated.schema_version !== CURRENT_SCHEMA_VERSION || raw.length < 10) this.storage.setItem(DATA_KEY, JSON.stringify(migrated));
      return migrated;
    } catch {
      logger.warn("failed to parse stored demo dataset; keeping defaults");
      return this.defaults;
    }
  }

  /**
   * Persist updated dataset snapshot to versioned localStorage.
   * @param next Next HubDataset state.
   * @returns Persisted HubDataset.
   */
  protected save(next: HubDataset): HubDataset {
    this.dataset = next;
    this.storage.setItem(DATA_KEY, JSON.stringify(next));
    return next;
  }

  /**
   * Look up currently signed-in active member profile.
   * @returns Active MemberProfile or null.
   */
  protected actor(): MemberProfile | null {
    if (!this.currentUserEmail) return null;
    return this.dataset.member_profiles.find((m) => m.email.toLowerCase() === this.currentUserEmail?.toLowerCase() && m.is_active) ?? null;
  }

  /**
   * Ensure a signed-in active member exists before executing mutations.
   * @returns Authenticated MemberProfile.
   */
  protected requireActor(): MemberProfile {
    const actor = this.actor();
    if (!actor) throw new Error("請先登入。");
    return actor;
  }

  /**
   * Retrieve active authenticated session if present and still whitelisted.
   * @returns AuthSession or null.
   */
  async getSession(): Promise<AuthSession | null> {
    const user = this.actor();
    return user ? { user, mode: "demo", auth_method: this.authMethod } : null;
  }

  /**
   * Authenticate against `allowed_emails` whitelist (supporting member & advisor Magic Link, signup, and password reset).
   * @param input Login email and optional auth method.
   * @returns Active AuthSession.
   */
  async login(input: LoginInput): Promise<AuthSession> {
    const method = input.method ?? "demo_switch";
    if (method === "signup") {
      if ((input.password || "").length < 6) throw new Error("密碼長度至少需 6 個字元。");
      const { next, profile } = applyWhitelistLogin(this.dataset, input.email, "password");
      this.authMethod = "password";
      this.currentUserEmail = profile.email; this.storage.setItem(SESSION_KEY, profile.email); this.save(next);
      return { user: profile, mode: "demo", auth_method: "password" };
    }
    if (method === "reset_password") {
      applyWhitelistLogin(this.dataset, input.email, "password");
      throw new Error(`Demo 模式預覽：已模擬寄送重設密碼連結至 ${input.email.trim().toLowerCase()}。`);
    }
    this.authMethod = method; const { next, profile } = applyWhitelistLogin(this.dataset, input.email, method);
    this.currentUserEmail = profile.email; this.storage.setItem(SESSION_KEY, profile.email); this.save(next);
    return { user: profile, mode: "demo", auth_method: method };
  }

  /**
   * Validate password update in Demo mode.
   * @param newPassword New password (minimum 6 characters).
   */
  async updatePassword(newPassword: string): Promise<void> {
    if (newPassword.length < 6) throw new Error("密碼長度至少需 6 個字元。");
  }

  /** Sign out current Demo actor. */
  async logout(): Promise<void> { this.currentUserEmail = null; this.storage.removeItem(SESSION_KEY); }

  /**
   * Return current dataset snapshot.
   * @returns HubDataset snapshot.
   */
  async getDataset(): Promise<HubDataset> { return this.dataset; }

  /**
   * Subscribe to cross-tab storage updates in Demo Mode.
   * @param onChange Callback invoked when local storage changes.
   * @returns Cleanup unsubscribe callback.
   */
  subscribeChanges(onChange: () => void): () => void {
    if (typeof window === "undefined") return () => {};
    /**
     * Reload local demo dataset when another browser tab writes to localStorage.
     * @param e Browser storage change event.
     */
    const onStorage = (e: StorageEvent) => { if (e.key === DATA_KEY) { this.dataset = this.loadOrInitDataset(); onChange(); } };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }
}
