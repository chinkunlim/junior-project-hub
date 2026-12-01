-- =============================================================================
-- 012 — Publish collaboration tables to Supabase Realtime (postgres_changes)
-- Without this, Realtime never emits row changes and other members only see updates
-- after a manual reload or tab refocus. Idempotent: skips tables already published and
-- skips entirely when the publication is FOR ALL TABLES. Non-destructive (no DROP).
-- RLS still applies: each client only receives rows its SELECT policy allows.
-- =============================================================================

DO $$
DECLARE
  t TEXT;
  all_tables BOOLEAN;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;

  SELECT puballtables INTO all_tables FROM pg_publication WHERE pubname = 'supabase_realtime';
  IF all_tables THEN
    RETURN;
  END IF;

  FOREACH t IN ARRAY ARRAY[
    'tasks', 'task_comments', 'discussions', 'announcements', 'phases', 'phase_checklists',
    'schedule_events', 'meeting_notes', 'resources', 'resource_annotations', 'audit_logs'
  ] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = t)
       AND NOT EXISTS (
         SELECT 1 FROM pg_publication_tables
         WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
       ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
