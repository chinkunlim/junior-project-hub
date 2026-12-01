/**
 * @file Contract tests verifying Supabase SQL schema, RLS policies, immutable audit triggers, and idempotent seed.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readSql = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf-8");
// Refs: supabase/migrations is the single source of truth; 001_init.sql holds schema, RLS, triggers and seed.
const INIT_SQL = "supabase/migrations/001_init.sql";
const SEED_MARKER = "-- Junior Project Hub — Idempotent Seed Data";
/**
 * Return only the seed section of the initial migration.
 * @returns {string} SQL text from the seed header to the end of 001_init.sql.
 */
const readSeedSection = () => {
  const sql = readSql(INIT_SQL);
  const start = sql.indexOf(SEED_MARKER);
  assert.ok(start >= 0, "001_init.sql must contain the idempotent seed section");
  return sql.slice(start);
};

const EXPECTED_TABLES = [
  "project_settings",
  "role_templates",
  "email_automation_settings",
  "report_automation_settings",
  "user_preferences",
  "allowed_emails",
  "member_profiles",
  "phases",
  "phase_checklists",
  "tasks",
  "task_comments",
  "discussions",
  "announcements",
  "schedule_events",
  "meeting_notes",
  "resources",
  "audit_logs",
  "email_outbox",
  "weekly_reports",
];

test("Supabase 001_init.sql schema defines all tables non-destructively with zero DROP TABLE", () => {
  const schema = readSql(INIT_SQL);
  assert.equal(/\bDROP\s+TABLE\b/i.test(schema), false);
  for (const tbl of EXPECTED_TABLES) {
    assert.match(schema, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`), `missing table ${tbl}`);
  }
});

test("Supabase 001_init.sql RLS enables RLS on every table and locks audit_logs append-only", () => {
  const rls = readSql(INIT_SQL);
  for (const tbl of EXPECTED_TABLES) {
    assert.match(rls, new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`), `missing RLS on ${tbl}`);
  }
  assert.match(rls, /REVOKE UPDATE, DELETE, TRUNCATE ON public\.audit_logs FROM anon, authenticated/);
  assert.match(rls, /public\.has_permission\('audit\.view_all'\)/);
});

test("Supabase 001_init.sql triggers enforces immutable audit_logs and whitelist sync", () => {
  const triggers = readSql(INIT_SQL);
  assert.match(triggers, /BEFORE UPDATE OR DELETE ON public\.audit_logs/);
  assert.match(triggers, /RAISE EXCEPTION/);
  assert.match(triggers, /trg_auth_user_whitelist_sync/);
});

test("Supabase 001_init.sql seed is 100% idempotent (ON CONFLICT DO NOTHING) and includes all 6 NDHU members", () => {
  const seedSql = readSeedSection();
  const seedJson = JSON.parse(fs.readFileSync(path.join(ROOT, "seed/project-seed.json"), "utf-8"));
  const insertCount = (seedSql.match(/\bINSERT INTO\b/gi) || []).length;
  const conflictCount = (seedSql.match(/ON CONFLICT\s*\([^)]+\)\s*DO NOTHING/gi) || []).length;
  assert.equal(insertCount > 0, true);
  assert.equal(conflictCount, insertCount, "every INSERT in seed.sql must use ON CONFLICT (...) DO NOTHING");
  for (const member of seedJson.allowed_emails) {
    assert.equal(seedSql.includes(member.email), true, `missing seed member ${member.email}`);
  }
  const initMigration = readSql("supabase/migrations/001_init.sql");
  assert.equal(initMigration.includes(seedSql.trim()), true);
});

test("Supabase migration 002_phase_early_start.sql non-destructively adds started_early columns", () => {
  const schema = readSql(INIT_SQL);
  const m002 = readSql("supabase/migrations/002_phase_early_start.sql");
  assert.match(schema, /started_early\s+BOOLEAN\s+NOT\s+NULL\s+DEFAULT\s+false/i);
  assert.match(m002, /ALTER\s+TABLE\s+public\.phases/i);
  assert.match(m002, /ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+started_early/i);
  assert.match(m002, /ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+started_by/i);
  assert.match(m002, /ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+started_at/i);
});

test("Supabase migration 003_soft_delete_archive.sql non-destructively adds archived_at and archived_by columns", () => {
  const schema = readSql(INIT_SQL);
  const m003 = readSql("supabase/migrations/003_soft_delete_archive.sql");
  for (const tbl of ["tasks", "announcements", "resources"]) {
    assert.match(schema, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}[\\s\\S]*?archived_at\\s+TIMESTAMPTZ`, "i"));
    assert.match(m003, new RegExp(`ALTER TABLE public\\.${tbl}[\\s\\S]*?ADD COLUMN IF NOT EXISTS archived_at`, "i"));
    assert.match(m003, new RegExp(`ALTER TABLE public\\.${tbl}[\\s\\S]*?ADD COLUMN IF NOT EXISTS archived_by`, "i"));
  }
});

test("Supabase migration 004_discussion_phase_link.sql non-destructively adds phase_id and resolved tracking", () => {
  const schema = readSql(INIT_SQL);
  const m004 = readSql("supabase/migrations/004_discussion_phase_link.sql");
  assert.match(schema, /CREATE TABLE IF NOT EXISTS public\.discussions[\s\S]*?phase_id\s+TEXT/i);
  assert.match(m004, /ALTER TABLE public\.discussions/i);
  assert.match(m004, /ADD COLUMN IF NOT EXISTS phase_id/i);
  assert.match(m004, /ADD COLUMN IF NOT EXISTS resolved_by/i);
  assert.match(m004, /ADD COLUMN IF NOT EXISTS resolved_at/i);
});

test("Supabase migration 005_collaboration_enhancements.sql adds dependencies, acks, and advisor review columns", () => {
  const schema = readSql(INIT_SQL);
  const m005 = readSql("supabase/migrations/005_collaboration_enhancements.sql");
  assert.match(schema, /blocked_by_task_ids\s+TEXT\[\]/i);
  assert.match(schema, /acknowledged_by\s+TEXT\[\]/i);
  assert.match(schema, /advisor_review_status\s+TEXT/i);
  assert.match(m005, /ADD COLUMN IF NOT EXISTS blocked_by_task_ids/i);
  assert.match(m005, /ADD COLUMN IF NOT EXISTS acknowledged_by/i);
  assert.match(m005, /ADD COLUMN IF NOT EXISTS advisor_review_status/i);
  assert.match(m005, /ADD COLUMN IF NOT EXISTS advisor_review_note/i);
});

test("Supabase migration 006_rls_rpc_and_locks.sql secures acknowledge_item and submit_advisor_review RPCs", () => {
  const m006 = readSql("supabase/migrations/006_rls_rpc_and_locks.sql");
  assert.match(m006, /CREATE OR REPLACE FUNCTION public\.acknowledge_item/i);
  assert.match(m006, /CREATE OR REPLACE FUNCTION public\.submit_advisor_review/i);
  assert.match(m006, /SECURITY DEFINER/i);
  assert.match(m006, /SET search_path = public/i);
  assert.match(m006, /REVOKE ALL ON FUNCTION public\.acknowledge_item\(TEXT, TEXT\) FROM PUBLIC/i);
  assert.match(m006, /GRANT EXECUTE ON FUNCTION public\.submit_advisor_review\(TEXT, TEXT, TEXT, TEXT\) TO authenticated/i);
});

test("Supabase migration 007_atomic_bundle_rpc.sql secures atomic import_publish_bundle RPC", () => {
  const m007 = readSql("supabase/migrations/007_atomic_bundle_rpc.sql");
  assert.match(m007, /CREATE OR REPLACE FUNCTION public\.import_publish_bundle\(p_payload JSONB\)/i);
  assert.match(m007, /SECURITY DEFINER/i);
  assert.match(m007, /SET search_path = public/i);
  assert.match(m007, /public\.is_whitelisted_user\(\)/i);
  assert.match(m007, /REVOKE ALL ON FUNCTION public\.import_publish_bundle\(JSONB\) FROM PUBLIC/i);
  assert.match(m007, /GRANT EXECUTE ON FUNCTION public\.import_publish_bundle\(JSONB\) TO authenticated/i);
});

test("Supabase migration 013 restricts chat and presence to active whitelisted members", () => {
  const m013 = readSql("supabase/migrations/013_chat_presence_privacy.sql");
  assert.doesNotMatch(m013, /DROP\s+TABLE/i);
  assert.match(m013, /CREATE POLICY "chat_rooms_select_member"[\s\S]*?public\.is_whitelisted_user\(\)/i);
  assert.match(m013, /CREATE POLICY "chat_messages_select_active"[\s\S]*?public\.is_whitelisted_user\(\)/i);
  assert.match(m013, /ON realtime\.messages FOR SELECT TO authenticated[\s\S]*?jph-online-presence[\s\S]*?public\.is_whitelisted_user\(\)/i);
  assert.match(m013, /ON realtime\.messages FOR INSERT TO authenticated[\s\S]*?jph-online-presence[\s\S]*?public\.is_whitelisted_user\(\)/i);
  assert.match(m013, /'chat_messages'/);
  assert.match(m013, /'chat_rooms'/);
  assert.match(m013, /pg_publication_tables/i);
});
