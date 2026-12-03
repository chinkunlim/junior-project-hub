/**
 * @file Shared Edge Function caller guard (runtime-agnostic: no URL imports, so Node tests can load it).
 * The public anon key is NOT enough to call a function: the caller must present the service role key
 * (scheduled GitHub Actions job) or a signed-in user JWT belonging to an active whitelisted member.
 * Email recipients are restricted to active whitelisted addresses so a function can never be used as an open relay.
 */

/** Minimal shape of the admin (service-role) Supabase client this guard needs. */
export interface GuardClient {
  auth: { getUser: (jwt: string) => Promise<{ data: { user: { email?: string | null } | null }; error: unknown }> };
  // deno-lint-ignore no-explicit-any
  from: (table: string) => any;
}

/** Authorized caller. `service` = scheduled job with the service role key. */
export type Caller = { readonly kind: "service" } | { readonly kind: "member"; readonly email: string };

/** Rejection carrying the HTTP status to return (401 unauthenticated, 403 forbidden). */
export class AuthError extends Error {
  readonly status: 401 | 403;

  /**
   * Create an AuthError.
   * @param status HTTP status code.
   * @param message Human-readable reason (never includes secrets).
   */
  constructor(status: 401 | 403, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Compare two strings in constant time.
 * @param a First string.
 * @param b Second string.
 * @returns True when equal.
 */
function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Read the bearer token from the Authorization header.
 * @param req Incoming request.
 * @returns Token string or empty string.
 */
function bearerToken(req: Request): string {
  const header = req.headers.get("Authorization") || "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

/**
 * Read the `role` claim of a JWT without trusting it (verification happens separately).
 * @param token Bearer token.
 * @returns Role claim, or empty string when the token is not a JWT.
 */
function unverifiedJwtRole(token: string): string {
  const part = token.split(".")[1];
  if (!part) return "";
  try {
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
    return String((JSON.parse(json) as { role?: unknown }).role ?? "");
  } catch {
    return "";
  }
}

/**
 * Confirm a token is a real service key by calling an admin-only Auth endpoint with it (a forged or
 * user token gets 401/403 there). Used because the runtime SUPABASE_SERVICE_ROLE_KEY may be a different
 * key format than the legacy service_role JWT the scheduled job sends (ISSUE-009).
 * @param supabaseUrl Project URL.
 * @returns Verifier resolving true only for a working service key.
 */
export function adminApiServiceVerifier(supabaseUrl: string): (token: string) => Promise<boolean> {
  return async (token) => {
    const res = await fetch(`${supabaseUrl}/auth/v1/admin/users?per_page=1`, {
      headers: { apikey: token, Authorization: `Bearer ${token}` },
    });
    return res.ok;
  };
}

/**
 * Authorize the caller of an Edge Function.
 * @param req Incoming request.
 * @param client Service-role Supabase client (used to resolve the JWT and read member_profiles).
 * @param opts Service role key, optional permission the member must hold (e.g. "settings.manage"), and an
 *   optional server-side verifier for service tokens that differ from `serviceRoleKey`.
 * @returns Authorized Caller.
 */
export async function authorizeCaller(
  req: Request,
  client: GuardClient,
  opts: { readonly serviceRoleKey: string; readonly permission?: string; readonly isServiceToken?: (token: string) => Promise<boolean> },
): Promise<Caller> {
  const token = bearerToken(req);
  if (!token) throw new AuthError(401, "missing bearer token");
  if (safeEqual(token, opts.serviceRoleKey)) return { kind: "service" };
  if (opts.isServiceToken && (unverifiedJwtRole(token) === "service_role" || !token.startsWith("eyJ"))) {
    if (await opts.isServiceToken(token)) return { kind: "service" };
  }
  const { data, error } = await client.auth.getUser(token);
  const email = String(data?.user?.email || "").toLowerCase();
  if (error || !email) throw new AuthError(401, "invalid or anonymous session");
  const { data: profile } = await client.from("member_profiles").select("email,is_active,permissions").eq("email", email).maybeSingle();
  if (!profile || profile.is_active !== true) throw new AuthError(403, "not an active whitelisted member");
  if (opts.permission && profile.permissions?.[opts.permission] !== true) throw new AuthError(403, `missing permission ${opts.permission}`);
  return { kind: "member", email };
}

/**
 * Keep only recipients that are active whitelisted members (lower-cased, de-duplicated, order kept).
 * @param client Service-role Supabase client.
 * @param recipients Requested recipient addresses.
 * @returns Allowed recipient addresses.
 */
export async function filterAllowedRecipients(client: GuardClient, recipients: readonly unknown[]): Promise<string[]> {
  const { data } = await client.from("allowed_emails").select("email,is_active").eq("is_active", true);
  const allowed = new Set(((data ?? []) as Array<{ email: string }>).map((r) => String(r.email).toLowerCase()));
  const out: string[] = [];
  for (const r of recipients) {
    const email = String(r || "").trim().toLowerCase();
    if (allowed.has(email) && !out.includes(email)) out.push(email);
  }
  return out;
}

/**
 * Build a JSON error response for an AuthError or unexpected failure.
 * @param err Caught error.
 * @param headers CORS headers to include.
 * @returns Response with 401/403/500 status.
 */
export function errorResponse(err: unknown, headers: Record<string, string>): Response {
  const status = err instanceof AuthError ? err.status : 500;
  const message = err instanceof AuthError ? err.message : "internal error";
  if (!(err instanceof AuthError)) console.error("edge function failed", String(err));
  return new Response(JSON.stringify({ error: message }), { status, headers: { ...headers, "Content-Type": "application/json" } });
}
