-- Migration 008: Online team chat messages & custom monster avatar preference
-- Non-destructive incremental migration.

CREATE TABLE IF NOT EXISTS chat_messages (
  id text PRIMARY KEY,
  sender_email text NOT NULL,
  sender_name text NOT NULL,
  sender_nickname text NOT NULL,
  sender_avatar_id text,
  kind text NOT NULL DEFAULT 'general' CHECK (kind IN ('general', 'focus')),
  text text NOT NULL,
  encrypted_payload text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages (created_at DESC);

ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chat_messages_select_active" ON chat_messages;
CREATE POLICY "chat_messages_select_active"
  ON chat_messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM allowed_emails ae
      WHERE lower(ae.email) = lower(auth.jwt() ->> 'email')
        AND ae.is_active = true
    )
  );

DROP POLICY IF EXISTS "chat_messages_insert_self" ON chat_messages;
CREATE POLICY "chat_messages_insert_self"
  ON chat_messages FOR INSERT
  WITH CHECK (
    lower(sender_email) = lower(auth.jwt() ->> 'email')
    AND EXISTS (
      SELECT 1 FROM allowed_emails ae
      WHERE lower(ae.email) = lower(auth.jwt() ->> 'email')
        AND ae.is_active = true
    )
  );
