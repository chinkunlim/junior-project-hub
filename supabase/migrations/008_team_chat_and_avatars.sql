-- Migration 008: Online team chat rooms, encrypted messages & custom monster avatar preference
-- Non-destructive incremental migration.

CREATE TABLE IF NOT EXISTS chat_rooms (
  id text PRIMARY KEY,
  kind text NOT NULL DEFAULT 'group' CHECK (kind IN ('all', 'direct', 'group')),
  name text NOT NULL DEFAULT '',
  members text[] NOT NULL DEFAULT '{}',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE chat_rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chat_rooms_select_member" ON chat_rooms;
CREATE POLICY "chat_rooms_select_member"
  ON chat_rooms FOR SELECT
  USING (
    kind = 'all'
    OR lower(auth.jwt() ->> 'email') = ANY(members)
  );

DROP POLICY IF EXISTS "chat_rooms_insert_active" ON chat_rooms;
CREATE POLICY "chat_rooms_insert_active"
  ON chat_rooms FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM allowed_emails ae
      WHERE lower(ae.email) = lower(auth.jwt() ->> 'email')
        AND ae.is_active = true
    )
  );

DROP POLICY IF EXISTS "chat_rooms_update_member" ON chat_rooms;
CREATE POLICY "chat_rooms_update_member"
  ON chat_rooms FOR UPDATE
  USING (lower(auth.jwt() ->> 'email') = ANY(members));

CREATE TABLE IF NOT EXISTS chat_messages (
  id text PRIMARY KEY,
  room_id text NOT NULL DEFAULT 'all',
  sender_email text NOT NULL,
  sender_name text NOT NULL,
  sender_nickname text NOT NULL,
  sender_avatar_id text,
  kind text NOT NULL DEFAULT 'general' CHECK (kind IN ('general', 'focus')),
  text text NOT NULL,
  encrypted_payload text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_room_created ON chat_messages (room_id, created_at DESC);

ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chat_messages_select_active" ON chat_messages;
CREATE POLICY "chat_messages_select_active"
  ON chat_messages FOR SELECT
  USING (
    room_id = 'all'
    OR EXISTS (
      SELECT 1 FROM chat_rooms cr
      WHERE cr.id = chat_messages.room_id
        AND (cr.kind = 'all' OR lower(auth.jwt() ->> 'email') = ANY(cr.members))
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
