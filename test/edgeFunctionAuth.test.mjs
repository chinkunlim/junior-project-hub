/**
 * @file Offline tests for the Edge Function caller guard: only the service role (cron) or an active
 * whitelisted member may invoke functions, admin-only actions need a permission, and email recipients
 * are restricted to active whitelisted addresses.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { authorizeCaller, AuthError, filterAllowedRecipients } from "../supabase/functions/_shared/callerAuth.ts";

const SERVICE_KEY = "service-role-secret";

/**
 * Build a fake admin Supabase client.
 * @param {object} opts Fake auth user email, member profile row, and allowed emails.
 * @returns {object} Minimal client with auth.getUser and from().select() chains.
 */
function fakeClient({ email = null, profile = null, allowed = [] } = {}) {
  const chain = (rows) => {
    const c = {
      select: () => c, eq: () => c, in: () => c,
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      then: (ok, bad) => Promise.resolve({ data: rows, error: null }).then(ok, bad),
    };
    return c;
  };
  return {
    auth: { getUser: async (jwt) => (email && jwt === "user-jwt" ? { data: { user: { email } }, error: null } : { data: { user: null }, error: { message: "bad jwt" } }) },
    from: (table) => chain(table === "member_profiles" ? (profile ? [profile] : []) : allowed.map((e) => ({ email: e, is_active: true }))),
  };
}

/**
 * Build a request carrying a bearer token.
 * @param {string|null} token Bearer token or null for none.
 * @returns {Request} Request object.
 */
const req = (token) => new Request("https://x/functions/v1/f", { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {} });

test("authorizeCaller rejects a request without a bearer token", async () => {
  await assert.rejects(authorizeCaller(req(null), fakeClient(), { serviceRoleKey: SERVICE_KEY }), (e) => e instanceof AuthError && e.status === 401);
});

test("authorizeCaller rejects the public anon key / unknown JWT", async () => {
  await assert.rejects(authorizeCaller(req("anon-key"), fakeClient(), { serviceRoleKey: SERVICE_KEY }), (e) => e instanceof AuthError && e.status === 401);
});

test("authorizeCaller accepts the service role key (GitHub Actions cron)", async () => {
  const caller = await authorizeCaller(req(SERVICE_KEY), fakeClient(), { serviceRoleKey: SERVICE_KEY });
  assert.equal(caller.kind, "service");
});

test("authorizeCaller rejects a signed-in user who is not an active whitelisted member", async () => {
  const client = fakeClient({ email: "stranger@example.com", profile: null });
  await assert.rejects(authorizeCaller(req("user-jwt"), client, { serviceRoleKey: SERVICE_KEY }), (e) => e instanceof AuthError && e.status === 403);
});

test("authorizeCaller accepts an active member and enforces a required permission", async () => {
  const member = fakeClient({ email: "m@example.com", profile: { email: "m@example.com", is_active: true, permissions: { "settings.manage": false } } });
  const ok = await authorizeCaller(req("user-jwt"), member, { serviceRoleKey: SERVICE_KEY });
  assert.equal(ok.kind, "member");
  assert.equal(ok.email, "m@example.com");
  await assert.rejects(
    authorizeCaller(req("user-jwt"), member, { serviceRoleKey: SERVICE_KEY, permission: "settings.manage" }),
    (e) => e instanceof AuthError && e.status === 403,
  );
  const admin = fakeClient({ email: "a@example.com", profile: { email: "a@example.com", is_active: true, permissions: { "settings.manage": true } } });
  assert.equal((await authorizeCaller(req("user-jwt"), admin, { serviceRoleKey: SERVICE_KEY, permission: "settings.manage" })).kind, "member");
});

test("filterAllowedRecipients keeps only active whitelisted addresses (case-insensitive, deduped)", async () => {
  const client = fakeClient({ allowed: ["a@example.com", "b@example.com"] });
  const out = await filterAllowedRecipients(client, ["A@example.com", "evil@spam.test", "b@example.com", "a@example.com"]);
  assert.deepEqual(out, ["a@example.com", "b@example.com"]);
});

test("authorizeCaller accepts a service-role token that differs from the env key once the server verifies it", async () => {
  // Regression: on this project the runtime SUPABASE_SERVICE_ROLE_KEY is not the same string as the legacy
  // service_role JWT the GitHub Actions cron sends, so string equality alone rejected the cron with 401.
  const legacyServiceJwt = "legacy-service-jwt";
  const verified = [];
  const isServiceToken = async (t) => { verified.push(t); return t === legacyServiceJwt; };
  const caller = await authorizeCaller(req(legacyServiceJwt), fakeClient(), { serviceRoleKey: "new-format-secret", isServiceToken });
  assert.equal(caller.kind, "service");
  assert.deepEqual(verified, [legacyServiceJwt]);
});

test("authorizeCaller still rejects a token the server does not confirm as service role", async () => {
  const isServiceToken = async () => false;
  await assert.rejects(
    authorizeCaller(req("forged-service-claim"), fakeClient(), { serviceRoleKey: SERVICE_KEY, isServiceToken }),
    (e) => e instanceof AuthError && e.status === 401,
  );
});
