-- =============================================================================
-- 013 — Chat & presence privacy
-- 1. Chat rows are readable only by ACTIVE WHITELISTED members (008 only required a signed-in
--    Supabase user, so any self-registered account could read the all-team room).
-- 2. Chat tables are published to Realtime: the web app now receives messages through RLS-filtered
--    postgres_changes instead of a public broadcast channel (DMs no longer leak to listeners).
-- 3. The online-presence channel is private: Realtime Authorization admits whitelisted members only.
-- Idempotent and non-destructive (policies are replaced, no data is touched).
-- Run BEFORE deploying the web build that uses private presence channels.
-- =============================================================================

-- 1. Chat RLS ------------------------------------------------------------------
DROP POLICY IF EXISTS "chat_rooms_select_member" ON chat_rooms;
CREATE POLICY "chat_rooms_select_member"
  ON chat_rooms FOR SELECT
  USING (
    public.is_whitelisted_user()
    AND (kind = 'all' OR lower(auth.jwt() ->> 'email') = ANY(members))
  );

DROP POLICY IF EXISTS "chat_rooms_update_member" ON chat_rooms;
CREATE POLICY "chat_rooms_update_member"
  ON chat_rooms FOR UPDATE
  USING (public.is_whitelisted_user() AND lower(auth.jwt() ->> 'email') = ANY(members));

DROP POLICY IF EXISTS "chat_messages_select_active" ON chat_messages;
CREATE POLICY "chat_messages_select_active"
  ON chat_messages FOR SELECT
  USING (
    public.is_whitelisted_user()
    AND (
      room_id = 'all'
      OR EXISTS (
        SELECT 1 FROM chat_rooms cr
        WHERE cr.id = chat_messages.room_id
          AND (cr.kind = 'all' OR lower(auth.jwt() ->> 'email') = ANY(cr.members))
      )
    )
  );

-- 2. Publish chat tables to Realtime (same guard style as 012) -----------------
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
  FOREACH t IN ARRAY ARRAY['chat_messages', 'chat_rooms'] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = t)
       AND NOT EXISTS (
         SELECT 1 FROM pg_publication_tables
         WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
       ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- 3. Private presence channel (Realtime Authorization) ------------------------
DO $$
BEGIN
  IF to_regclass('realtime.messages') IS NULL THEN
    RAISE NOTICE 'realtime.messages not found; skipping presence policies (not a Supabase database?)';
    RETURN;
  END IF;

  EXECUTE 'DROP POLICY IF EXISTS "jph_presence_read" ON realtime.messages';
  EXECUTE $p$
    CREATE POLICY "jph_presence_read"
      ON realtime.messages FOR SELECT TO authenticated
      USING (
        realtime.topic() = 'jph-online-presence'
        AND realtime.messages.extension = 'presence'
        AND public.is_whitelisted_user()
      )
  $p$;

  EXECUTE 'DROP POLICY IF EXISTS "jph_presence_write" ON realtime.messages';
  EXECUTE $p$
    CREATE POLICY "jph_presence_write"
      ON realtime.messages FOR INSERT TO authenticated
      WITH CHECK (
        realtime.topic() = 'jph-online-presence'
        AND realtime.messages.extension = 'presence'
        AND public.is_whitelisted_user()
      )
  $p$;
END $$;
