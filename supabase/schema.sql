-- =============================================================================
-- Junior Project Hub — PostgreSQL Schema (15+ tables, non-destructive IF NOT EXISTS)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Project singleton settings
CREATE TABLE IF NOT EXISTS public.project_settings (
  id TEXT PRIMARY KEY DEFAULT 'singleton',
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  english_title TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  advisor_name TEXT NOT NULL DEFAULT '',
  advisor_email TEXT NOT NULL DEFAULT '',
  project_start_date DATE NOT NULL DEFAULT '2026-09-01',
  project_end_date DATE NOT NULL DEFAULT '2027-06-05',
  report_due_date DATE NOT NULL DEFAULT '2027-04-30',
  drive_root_url TEXT NOT NULL DEFAULT '',
  gas_bridge_url TEXT NOT NULL DEFAULT '',
  gas_bridge_token TEXT NOT NULL DEFAULT '',
  google_calendar_embed_url TEXT NOT NULL DEFAULT '',
  greeting_templates JSONB NOT NULL DEFAULT '{}'::jsonb,
  daily_quotes JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Role default permission templates
CREATE TABLE IF NOT EXISTS public.role_templates (
  role TEXT PRIMARY KEY CHECK (role IN ('admin', 'member', 'advisor')),
  label TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Email & Report automation settings (read dynamically by Edge Functions)
CREATE TABLE IF NOT EXISTS public.email_automation_settings (
  id TEXT PRIMARY KEY DEFAULT 'singleton',
  enabled BOOLEAN NOT NULL DEFAULT true,
  sender_name TEXT NOT NULL DEFAULT '專題協作中心',
  notify_on_task_assign BOOLEAN NOT NULL DEFAULT true,
  notify_on_status_change BOOLEAN NOT NULL DEFAULT false,
  notify_on_pinned_announcement BOOLEAN NOT NULL DEFAULT true,
  notify_before_advisor_meeting BOOLEAN NOT NULL DEFAULT true,
  notify_on_due_reminder BOOLEAN NOT NULL DEFAULT true,
  due_reminder_days INT[] NOT NULL DEFAULT '{3,1,0}',
  scan_time_local TEXT NOT NULL DEFAULT '09:00',
  timezone TEXT NOT NULL DEFAULT 'Asia/Taipei',
  subject_prefix TEXT NOT NULL DEFAULT '[腦中的小怪獸製造所]',
  template_body TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.report_automation_settings (
  id TEXT PRIMARY KEY DEFAULT 'singleton',
  daily_digest JSONB NOT NULL DEFAULT '{}'::jsonb,
  weekly_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. User UI preferences
CREATE TABLE IF NOT EXISTS public.user_preferences (
  email TEXT PRIMARY KEY,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Email whitelist (members + advisor)
CREATE TABLE IF NOT EXISTS public.allowed_emails (
  email TEXT PRIMARY KEY,
  student_id TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL,
  nickname TEXT NOT NULL DEFAULT '',
  default_role TEXT NOT NULL DEFAULT 'member' CHECK (default_role IN ('admin', 'member', 'advisor')),
  responsibility TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Member profiles with dynamic 14-permission JSONB matrix
CREATE TABLE IF NOT EXISTS public.member_profiles (
  email TEXT PRIMARY KEY REFERENCES public.allowed_emails(email) ON DELETE CASCADE,
  auth_user_id UUID UNIQUE,
  display_name TEXT NOT NULL,
  nickname TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member', 'advisor')),
  responsibility TEXT NOT NULL DEFAULT '',
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Project phases & checklist items (Gantt)
CREATE TABLE IF NOT EXISTS public.phases (
  id TEXT PRIMARY KEY,
  order_index INT NOT NULL,
  title TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  deliverables TEXT[] NOT NULL DEFAULT '{}',
  blocked BOOLEAN NOT NULL DEFAULT false,
  blocked_reason TEXT NOT NULL DEFAULT '',
  started_early BOOLEAN NOT NULL DEFAULT false,
  started_by TEXT,
  started_at DATE,
  advisor_review_status TEXT NOT NULL DEFAULT 'pending',
  advisor_review_note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.phase_checklists (
  id TEXT PRIMARY KEY,
  phase_id TEXT NOT NULL REFERENCES public.phases(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  owner_email TEXT NOT NULL DEFAULT '',
  completed BOOLEAN NOT NULL DEFAULT false,
  completed_by TEXT,
  completed_at DATE
);

-- 8. Tasks & comments
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  assignees TEXT[] NOT NULL DEFAULT '{}',
  tags TEXT[] NOT NULL DEFAULT '{}',
  due_date DATE,
  phase_id TEXT REFERENCES public.phases(id) ON DELETE SET NULL,
  subtasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  drive_links TEXT[] NOT NULL DEFAULT '{}',
  blocked BOOLEAN NOT NULL DEFAULT false,
  blocked_reason TEXT NOT NULL DEFAULT '',
  blocked_by_task_ids TEXT[] NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  archived_at TIMESTAMPTZ,
  archived_by TEXT
);

CREATE TABLE IF NOT EXISTS public.task_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  author_email TEXT NOT NULL,
  author_name TEXT NOT NULL,
  body TEXT NOT NULL,
  mentions TEXT[] NOT NULL DEFAULT '{}',
  attachment_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Cross-task discussions
CREATE TABLE IF NOT EXISTS public.discussions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  replies JSONB NOT NULL DEFAULT '[]'::jsonb,
  converted_task_ids TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  phase_id TEXT REFERENCES public.phases(id) ON DELETE SET NULL,
  resolved_by TEXT,
  resolved_at TIMESTAMPTZ
);

-- 10. Announcements
CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '團隊公告',
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  acknowledged_by TEXT[] NOT NULL DEFAULT '{}',
  author_email TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  archived_at TIMESTAMPTZ,
  archived_by TEXT
);

-- 11. Schedule events (milestones & advisor meetings)
CREATE TABLE IF NOT EXISTS public.schedule_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL CHECK (event_type IN ('milestone', 'advisor_meeting', 'task_deadline')),
  title TEXT NOT NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  location_or_meet TEXT NOT NULL DEFAULT '',
  agenda TEXT NOT NULL DEFAULT '',
  feedback TEXT NOT NULL DEFAULT '',
  checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'completed'))
);

-- 12. Meeting notes
CREATE TABLE IF NOT EXISTS public.meeting_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_type TEXT NOT NULL CHECK (meeting_type IN ('team', 'advisor')),
  title TEXT NOT NULL,
  meeting_date DATE NOT NULL,
  attendees TEXT[] NOT NULL DEFAULT '{}',
  summary TEXT NOT NULL DEFAULT '',
  advisor_feedback TEXT NOT NULL DEFAULT '',
  related_event_id TEXT REFERENCES public.schedule_events(id) ON DELETE SET NULL,
  action_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  acknowledged_by TEXT[] NOT NULL DEFAULT '{}',
  advisor_review_status TEXT NOT NULL DEFAULT 'pending',
  advisor_review_note TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. Google Drive & GitHub resources
CREATE TABLE IF NOT EXISTS public.resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual',
  added_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  archived_at TIMESTAMPTZ,
  archived_by TEXT
);

-- 14. Immutable Audit Logs (append-only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_email TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_title TEXT NOT NULL,
  before_data JSONB,
  after_data JSONB,
  summary TEXT NOT NULL DEFAULT ''
);

-- 15. Email Outbox & Weekly Report Archives
CREATE TABLE IF NOT EXISTS public.email_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  trigger_type TEXT NOT NULL,
  recipients TEXT[] NOT NULL DEFAULT '{}',
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
);

CREATE TABLE IF NOT EXISTS public.weekly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type TEXT NOT NULL CHECK (report_type IN ('daily', 'weekly')),
  period_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  markdown TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_module ON public.audit_logs (module);
CREATE INDEX IF NOT EXISTS idx_tasks_status_due ON public.tasks (status, due_date);
