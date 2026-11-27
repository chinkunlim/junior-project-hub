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
-- =============================================================================
-- Junior Project Hub — Row Level Security (Whitelist Gate + Dynamic 14 Permissions + Append-Only Audit)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.current_user_email()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

CREATE OR REPLACE FUNCTION public.is_whitelisted_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.allowed_emails a
    WHERE lower(a.email) = public.current_user_email()
      AND a.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(perm_key TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT COALESCE(
    (
      SELECT (mp.permissions ->> perm_key)::boolean
      FROM public.member_profiles mp
      WHERE lower(mp.email) = public.current_user_email()
        AND mp.is_active = true
      LIMIT 1
    ),
    false
  );
$$;

ALTER TABLE public.project_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_automation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_automation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allowed_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phase_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discussions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_reports ENABLE ROW LEVEL SECURITY;

-- Read access for active whitelisted team members and advisor
CREATE POLICY wl_read_settings ON public.project_settings FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_manage_settings ON public.project_settings FOR ALL USING (public.has_permission('settings.manage')) WITH CHECK (public.has_permission('settings.manage'));

CREATE POLICY wl_read_templates ON public.role_templates FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_manage_templates ON public.role_templates FOR ALL USING (public.has_permission('team.manage_permissions')) WITH CHECK (public.has_permission('team.manage_permissions'));

CREATE POLICY wl_read_email_auto ON public.email_automation_settings FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_manage_email_auto ON public.email_automation_settings FOR ALL USING (public.has_permission('settings.manage')) WITH CHECK (public.has_permission('settings.manage'));

CREATE POLICY wl_read_report_auto ON public.report_automation_settings FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_manage_report_auto ON public.report_automation_settings FOR ALL USING (public.has_permission('settings.manage')) WITH CHECK (public.has_permission('settings.manage'));

CREATE POLICY wl_own_prefs ON public.user_preferences FOR ALL USING (lower(email) = public.current_user_email()) WITH CHECK (lower(email) = public.current_user_email());

CREATE POLICY wl_read_allowed ON public.allowed_emails FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_manage_allowed ON public.allowed_emails FOR ALL USING (public.has_permission('team.manage_permissions')) WITH CHECK (public.has_permission('team.manage_permissions'));

CREATE POLICY wl_read_profiles ON public.member_profiles FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_manage_profiles ON public.member_profiles FOR ALL USING (public.has_permission('team.manage_permissions')) WITH CHECK (public.has_permission('team.manage_permissions'));

CREATE POLICY wl_read_phases ON public.phases FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_manage_phases ON public.phases FOR ALL USING (public.has_permission('schedule.manage')) WITH CHECK (public.has_permission('schedule.manage'));

CREATE POLICY wl_read_phase_chk ON public.phase_checklists FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_update_phase_chk ON public.phase_checklists FOR UPDATE USING (public.is_whitelisted_user()) WITH CHECK (public.is_whitelisted_user());

CREATE POLICY wl_read_tasks ON public.tasks FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_insert_tasks ON public.tasks FOR INSERT WITH CHECK (public.has_permission('tasks.create'));
CREATE POLICY wl_update_tasks ON public.tasks FOR UPDATE USING (
  public.has_permission('tasks.edit_any')
  OR (public.has_permission('tasks.edit_own') AND (created_by = public.current_user_email() OR public.current_user_email() = ANY(assignees)))
);
CREATE POLICY wl_delete_tasks ON public.tasks FOR DELETE USING (public.has_permission('tasks.delete'));

CREATE POLICY wl_read_comments ON public.task_comments FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_insert_comments ON public.task_comments FOR INSERT WITH CHECK (public.is_whitelisted_user());

CREATE POLICY wl_read_discussions ON public.discussions FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_write_discussions ON public.discussions FOR ALL USING (public.is_whitelisted_user()) WITH CHECK (public.is_whitelisted_user());

CREATE POLICY wl_read_announcements ON public.announcements FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_insert_announcements ON public.announcements FOR INSERT WITH CHECK (public.has_permission('announcements.create'));
CREATE POLICY wl_mod_announcements ON public.announcements FOR UPDATE USING (public.has_permission('announcements.pin_or_delete_any'));
CREATE POLICY wl_del_announcements ON public.announcements FOR DELETE USING (public.has_permission('announcements.pin_or_delete_any'));

CREATE POLICY wl_read_schedule ON public.schedule_events FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_manage_schedule ON public.schedule_events FOR ALL USING (public.has_permission('schedule.manage')) WITH CHECK (public.has_permission('schedule.manage'));

CREATE POLICY wl_read_meetings ON public.meeting_notes FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_manage_meetings ON public.meeting_notes FOR ALL USING (public.has_permission('meetings.manage')) WITH CHECK (public.has_permission('meetings.manage'));

CREATE POLICY wl_read_resources ON public.resources FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_manage_resources ON public.resources FOR ALL USING (public.has_permission('resources.manage')) WITH CHECK (public.has_permission('resources.manage'));

CREATE POLICY wl_read_outbox ON public.email_outbox FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_read_reports ON public.weekly_reports FOR SELECT USING (public.is_whitelisted_user());
CREATE POLICY wl_insert_reports ON public.weekly_reports FOR INSERT WITH CHECK (public.is_whitelisted_user());

-- Append-Only Audit Logs: SELECT only for audit.view_all; INSERT for whitelisted users; NEVER UPDATE/DELETE
CREATE POLICY wl_read_audit ON public.audit_logs FOR SELECT USING (public.has_permission('audit.view_all'));
CREATE POLICY wl_insert_audit ON public.audit_logs FOR INSERT WITH CHECK (public.is_whitelisted_user());

REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM anon, authenticated;
-- =============================================================================
-- Junior Project Hub — Triggers (Auth Sync, Immutable Audit Guard & Auto Audit)
-- =============================================================================

-- 1. Block any UPDATE or DELETE on audit_logs even from privileged roles
CREATE OR REPLACE FUNCTION public.fn_prevent_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only: UPDATE and DELETE are strictly prohibited';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_prevent_audit_mutation();

-- 2. Sync new Supabase Auth user to member_profiles when whitelisted
CREATE OR REPLACE FUNCTION public.fn_sync_auth_user_to_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  wl RECORD;
  tpl JSONB;
BEGIN
  SELECT * INTO wl FROM public.allowed_emails WHERE lower(email) = lower(NEW.email) AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Email % is not on the active whitelist', NEW.email;
  END IF;
  SELECT permissions INTO tpl FROM public.role_templates WHERE role = wl.default_role;
  INSERT INTO public.member_profiles (email, auth_user_id, display_name, nickname, role, responsibility, permissions, is_active)
  VALUES (lower(wl.email), NEW.id, wl.display_name, wl.nickname, wl.default_role, wl.responsibility, coalesce(tpl, '{}'::jsonb), true)
  ON CONFLICT (email) DO UPDATE SET auth_user_id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auth_user_whitelist_sync ON auth.users;
CREATE TRIGGER trg_auth_user_whitelist_sync
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_auth_user_to_profile();

-- 3. Generic audit trigger recording Before -> After snapshots
CREATE OR REPLACE FUNCTION public.fn_write_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_actor_email TEXT := coalesce(nullif(public.current_user_email(), ''), 'system');
  v_actor_name TEXT;
  v_action TEXT;
  v_target_id TEXT;
  v_target_title TEXT;
  v_before JSONB := NULL;
  v_after JSONB := NULL;
BEGIN
  SELECT coalesce(display_name, v_actor_email) INTO v_actor_name FROM public.member_profiles WHERE lower(email) = v_actor_email LIMIT 1;
  IF TG_OP = 'INSERT' THEN
    v_action := 'create';
    v_after := to_jsonb(NEW);
    v_target_id := coalesce(v_after ->> 'id', v_after ->> 'email', '');
    v_target_title := coalesce(v_after ->> 'title', v_after ->> 'display_name', TG_TABLE_NAME);
  ELSIF TG_OP = 'UPDATE' THEN
    v_action := 'update';
    v_before := to_jsonb(OLD);
    v_after := to_jsonb(NEW);
    v_target_id := coalesce(v_after ->> 'id', v_after ->> 'email', '');
    v_target_title := coalesce(v_after ->> 'title', v_after ->> 'display_name', TG_TABLE_NAME);
  ELSE
    v_action := 'delete';
    v_before := to_jsonb(OLD);
    v_target_id := coalesce(v_before ->> 'id', v_before ->> 'email', '');
    v_target_title := coalesce(v_before ->> 'title', v_before ->> 'display_name', TG_TABLE_NAME);
  END IF;
  INSERT INTO public.audit_logs (actor_email, actor_name, module, action, target_id, target_title, before_data, after_data, summary)
  VALUES (v_actor_email, coalesce(v_actor_name, v_actor_email), TG_TABLE_NAME, v_action, v_target_id, v_target_title, v_before, v_after, TG_TABLE_NAME || '.' || v_action || ' ' || v_target_title);
  RETURN coalesce(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_tasks ON public.tasks;
CREATE TRIGGER trg_audit_tasks AFTER INSERT OR UPDATE OR DELETE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.fn_write_audit_log();

DROP TRIGGER IF EXISTS trg_audit_phases ON public.phase_checklists;
CREATE TRIGGER trg_audit_phases AFTER UPDATE ON public.phase_checklists FOR EACH ROW EXECUTE FUNCTION public.fn_write_audit_log();

DROP TRIGGER IF EXISTS trg_audit_announcements ON public.announcements;
CREATE TRIGGER trg_audit_announcements AFTER INSERT OR UPDATE OR DELETE ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.fn_write_audit_log();

DROP TRIGGER IF EXISTS trg_audit_schedule ON public.schedule_events;
CREATE TRIGGER trg_audit_schedule AFTER INSERT OR UPDATE OR DELETE ON public.schedule_events FOR EACH ROW EXECUTE FUNCTION public.fn_write_audit_log();

DROP TRIGGER IF EXISTS trg_audit_meetings ON public.meeting_notes;
CREATE TRIGGER trg_audit_meetings AFTER INSERT OR UPDATE OR DELETE ON public.meeting_notes FOR EACH ROW EXECUTE FUNCTION public.fn_write_audit_log();

DROP TRIGGER IF EXISTS trg_audit_profiles ON public.member_profiles;
CREATE TRIGGER trg_audit_profiles AFTER INSERT OR UPDATE ON public.member_profiles FOR EACH ROW EXECUTE FUNCTION public.fn_write_audit_log();
-- =============================================================================
-- Junior Project Hub — Idempotent Seed Data (《腦中的小怪獸製造所》)
-- Every INSERT uses ON CONFLICT DO NOTHING so re-running never overwrites live admin data.
-- =============================================================================

INSERT INTO public.project_settings (
  id, title, subtitle, english_title, department, advisor_name, advisor_email,
  project_start_date, project_end_date, report_due_date, greeting_templates, daily_quotes
) VALUES (
  'singleton',
  '腦中的小怪獸製造所',
  '以生成式 AI 外化負向想法促進情緒調節之前導性研究',
  'Monster Factory of the Mind: A Feasibility Study of Externalizing Negative Thoughts with Generative AI to Support Emotion Regulation',
  '國立東華大學諮商與臨床心理學系',
  '黃老師',
  '',
  '2026-09-01',
  '2027-06-05',
  '2027-04-30',
  '{"morning":"早安，{{nickname}}。今天想先推進哪一個階段的進度？","afternoon":"午安，{{nickname}}。看看本週待辦與小怪獸研究的新動態吧。","evening":"晚安，{{nickname}}。辛苦了，記得喝口水再整理今天的收穫。"}'::jsonb,
  '{"enabled":true,"date_specials":{"2026-11-30":"今天是計劃書繳交日！先把文件送出去，晚上的鹹酥雞吃起來特別香。","2027-01-05":"IRB 送審日：我們和倫理審查之間，只差按下送出的那一根手指頭。","2027-02-15":"系統版本凍結日：從今天起提示詞不准再手癢亂改，讓小怪獸安心上班。","2027-03-31":"40 位同學施測關門日！每位參與者都是幫我們把 p 值推向美好的貴人。","2027-04-30":"專題報告繳交日！把最後一個句點打完，今天你就是全系最帥的學者。"},"pool":["拖延症說它明天一定會幫你寫，但昨天它也是這樣說的；先開檔案打五分鐘就好！","腦中的小怪獸很愛加班，但你今天把這一項勾完就可以準時下班。","完美的初稿不存在，但準時交出去的初稿會自己發光。"]}'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.role_templates (role, label, permissions) VALUES
  ('admin', 'Admin 隊長 / 管理者', '{"tasks.create":true,"tasks.edit_own":true,"tasks.edit_any":true,"tasks.delete":true,"tasks.assign":true,"announcements.create":true,"announcements.pin_or_delete_any":true,"schedule.manage":true,"meetings.manage":true,"resources.manage":true,"audit.view_all":true,"audit.export":true,"team.manage_permissions":true,"settings.manage":true}'::jsonb),
  ('member', 'Member 團隊組員', '{"tasks.create":true,"tasks.edit_own":true,"tasks.edit_any":true,"tasks.delete":false,"tasks.assign":true,"announcements.create":true,"announcements.pin_or_delete_any":false,"schedule.manage":true,"meetings.manage":true,"resources.manage":true,"audit.view_all":true,"audit.export":false,"team.manage_permissions":false,"settings.manage":false}'::jsonb),
  ('advisor', 'Advisor 指導老師（檢視與建議）', '{"tasks.create":false,"tasks.edit_own":false,"tasks.edit_any":false,"tasks.delete":false,"tasks.assign":false,"announcements.create":false,"announcements.pin_or_delete_any":false,"schedule.manage":true,"meetings.manage":true,"resources.manage":false,"audit.view_all":true,"audit.export":false,"team.manage_permissions":false,"settings.manage":false}'::jsonb)
ON CONFLICT (role) DO NOTHING;

INSERT INTO public.email_automation_settings (
  id, enabled, sender_name, template_body
) VALUES (
  'singleton',
  true,
  '小怪獸專題協作中心',
  '{{member_name}} 您好：任務「{{task_title}}」將於 {{due_date}} 到期，請登入工作區更新進度。'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.report_automation_settings (id, daily_digest, weekly_report) VALUES (
  'singleton',
  '{"enabled":true,"time_local":"21:00","recipient_mode":"all_members","sections":["weekly_todos","blocked_and_overdue","daily_quote"]}'::jsonb,
  '{"enabled":true,"time_local":"09:00","day_of_week":5,"recipient_mode":"members_and_advisor","sections":["weekly_todos","phase_progress","weekly_completed","blocked_and_overdue","member_contributions","next_advisor_meeting","daily_quote"]}'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.allowed_emails (email, student_id, display_name, nickname, default_role, responsibility, is_active) VALUES
  ('s001@example.edu', 'S001', '王小明', '小明', 'admin', '計畫統籌、研究設計、系統開發與 AI 提示設計', true),
  ('s002@example.edu', 'S002', '陳小華', '小華', 'member', '文獻探討、量表中文版與授權確認', true),
  ('s003@example.edu', 'S003', '李小美', '小美', 'member', '怪獸視覺風格與介面設計、使用者測試', true),
  ('s004@example.edu', 'S004', '張小芸', '小芸', 'member', '倫理審查文件、參與者招募、海報製作', true),
  ('s005@example.edu', 'S005', '吳小安', '小安', 'member', '施測與訪談流程規劃、前導測試、質性編碼', true),
  ('s006@example.edu', 'S006', '周小晴', '小晴', 'member', '文獻整理、資料分析、報告統整', true)
ON CONFLICT (email) DO NOTHING;

INSERT INTO public.member_profiles (email, display_name, nickname, role, responsibility, permissions, is_active)
SELECT a.email, a.display_name, a.nickname, a.default_role, a.responsibility, rt.permissions, a.is_active
FROM public.allowed_emails a
JOIN public.role_templates rt ON rt.role = a.default_role
ON CONFLICT (email) DO NOTHING;

INSERT INTO public.phases (id, order_index, title, start_date, end_date, deliverables) VALUES
  ('phase-1', 1, '階段一：研究構想與文獻探討', '2026-09-01', '2026-10-31', ARRAY['研究架構','文獻探討初稿']),
  ('phase-2', 2, '階段二：計劃書撰寫與系統開發', '2026-11-01', '2026-12-31', ARRAY['專題計劃書','系統雛形','研究工具','倫理審查送件資料']),
  ('phase-3', 3, '階段三：倫理審查與前導測試', '2027-01-01', '2027-02-15', ARRAY['倫理審查通過證明','修正並凍結版系統']),
  ('phase-4', 4, '階段四：招募與正式施測（N = 40）', '2027-02-20', '2027-03-31', ARRAY['前後測資料','訪談逐字稿','系統去識別化紀錄']),
  ('phase-5', 5, '階段五：資料分析', '2027-03-25', '2027-04-12', ARRAY['量化統計分析結果','質性主題編碼表','統計圖表']),
  ('phase-6', 6, '階段六：報告撰寫、繳交與成果發表', '2027-04-08', '2027-06-05', ARRAY['專題研究報告','成果發表海報','系統展示版'])
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.phase_checklists (id, phase_id, title, owner_email, completed, completed_by, completed_at) VALUES
  ('p1-1', 'phase-1', '擬訂研究主題與四項研究問題（H1–H3 與質性探索）', 's001@example.edu', true, '王小明', '2026-10-20'),
  ('p1-2', 'phase-1', '彙整認知扭曲、情緒調節、外化與 AI 心理介入相關文獻', 's002@example.edu', true, '陳小華', '2026-10-28'),
  ('p1-3', 'phase-1', '聚焦讀心術、災難化、過度概化、非黑即白四類認知扭曲並完成初稿', 's006@example.edu', true, '周小晴', '2026-10-31'),
  ('p2-1', 'phase-2', '完成大學部專題製作計劃書、報名表與著作使用同意書（11/30 截止）', 's001@example.edu', false, NULL, NULL),
  ('p2-2', 'phase-2', '設計系統四大區域流程（事件選擇、怪獸養成、認知重構、怪獸收容）與 JSON Prompt', 's001@example.edu', false, NULL, NULL),
  ('p2-3', 'phase-2', '建立六隻基本怪獸視覺風格與互動介面原型', 's003@example.edu', false, NULL, NULL),
  ('p2-4', 'phase-2', '規劃雙重危機字詞偵測與轉介畫面（校內諮商中心 / 1925 / 1995 / 1980）', 's001@example.edu', false, NULL, NULL),
  ('p2-5', 'phase-2', '確認 SSCS 狀態自我慈悲與 UES 使用者經驗量表中文版與授權', 's002@example.edu', false, NULL, NULL),
  ('p2-6', 'phase-2', '備齊研究倫理審查送件文件與知情同意書', 's004@example.edu', false, NULL, NULL),
  ('p3-1', 'phase-3', '1 月初正式送出研究倫理審查', 's004@example.edu', false, NULL, NULL),
  ('p3-2', 'phase-3', '請指導老師審閱系統提示詞與安全規則並凍結系統版本', 's001@example.edu', false, NULL, NULL),
  ('p3-3', 'phase-3', '邀請 3–5 名同學進行可用性前導測試並記錄修正介面與流程時間', 's005@example.edu', false, NULL, NULL),
  ('p4-1', 'phase-4', '開學後公開招募東華大學 18 歲以上在學學生 40 名（排除助教修課學生）', 's004@example.edu', false, NULL, NULL),
  ('p4-2', 'phase-4', '完成 40 人次單次 40 分鐘個別施測（前測 → 系統體驗 → 後測 → 半結構訪談）', 's005@example.edu', false, NULL, NULL),
  ('p4-3', 'phase-4', '訪談錄音逐字稿同步轉錄並去識別化後刪除錄音檔', 's005@example.edu', false, NULL, NULL),
  ('p5-1', 'phase-5', '量化分析：成對樣本 t 檢定 / Wilcoxon 符號等級檢定與 Cohen''s d', 's006@example.edu', false, NULL, NULL),
  ('p5-2', 'phase-5', '系統紀錄統計：怪獸類型分布、認知扭曲分布與各區停留時間', 's001@example.edu', false, NULL, NULL),
  ('p5-3', 'phase-5', '質性訪談逐字稿主題分析（Braun & Clarke, 2006）雙人編碼', 's005@example.edu', false, NULL, NULL),
  ('p6-1', 'phase-6', '撰寫研究結果與討論、APA 第 7 版文獻校對並於 4/30 前繳交報告', 's006@example.edu', false, NULL, NULL),
  ('p6-2', 'phase-6', '製作成果發表海報與去識別化「怪獸圖鑑」展示資料', 's004@example.edu', false, NULL, NULL),
  ('p6-3', 'phase-6', '準備成果發表週系統現場展示版（示範情境、不保存觀眾輸入）', 's003@example.edu', false, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.schedule_events (id, event_type, title, start_at, end_at, location_or_meet, agenda, checklist) VALUES
  ('evt-m1', 'milestone', '報名表與專題計劃書繳交截止', '2026-11-30T17:00:00+08:00', '2026-11-30T17:00:00+08:00', '諮臨系辦', '', '[]'::jsonb),
  ('evt-adv-1', 'advisor_meeting', '指導老師確認會議：研究設計與 IRB 送審前定案', '2026-12-03T14:00:00+08:00', '2026-12-03T15:00:00+08:00', '黃老師研究室', '確認與指導老師討論之 8 項研究設計、量表授權與 AI 提示詞界線。', '[{"id":"ac-1","title":"是否加入「文字重構」對照組（樣本數由 40 增為雙倍）","done":false},{"id":"ac-2","title":"確認計畫主持人與研究倫理審查（IRB）送審單位與時程","done":false},{"id":"ac-3","title":"確認 SSCS 短版與 UES 短版中文版來源與使用授權","done":false},{"id":"ac-4","title":"確定預計投稿之研討會或期刊目標","done":false},{"id":"ac-5","title":"確認招募範圍限定 18 歲以上大學生","done":false},{"id":"ac-6","title":"確認使用的 AI 服務廠商、費用分攤與不訓練資料政策","done":false},{"id":"ac-7","title":"確認展區保留「記憶重構區」而論文統一稱「認知重構」","done":false},{"id":"ac-8","title":"請老師審閱系統提示詞與危機安全規則後凍結版本","done":false}]'::jsonb),
  ('evt-m2', 'milestone', '研究倫理審查（IRB）送件', '2027-01-05T12:00:00+08:00', '2027-01-05T12:00:00+08:00', '線上審查系統', '', '[]'::jsonb),
  ('evt-m3', 'milestone', '前導測試完成與系統版本凍結', '2027-02-15T18:00:00+08:00', '2027-02-15T18:00:00+08:00', '專題協作中心', '', '[]'::jsonb),
  ('evt-m4', 'milestone', '完成 40 名參與者正式施測與訪談', '2027-03-31T18:00:00+08:00', '2027-03-31T18:00:00+08:00', '東華大學施測室', '', '[]'::jsonb),
  ('evt-m5', 'milestone', '專題研究報告正式繳交截止', '2027-04-30T17:00:00+08:00', '2027-04-30T17:00:00+08:00', '諮臨系辦', '', '[]'::jsonb),
  ('evt-m6', 'milestone', '系上成果發表週（海報＋系統展示）', '2027-06-01T09:00:00+08:00', '2027-06-05T17:00:00+08:00', '國立東華大學', '', '[]'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.discussions (id, title, author_email, status, items) VALUES (
  'disc-1',
  '待與黃老師確認的 8 項研究與系統決策',
  's001@example.edu',
  'open',
  '["是否加入「文字重構」對照組（影響樣本數與倫理審查內容）","計畫主持人人選與 IRB 送審單位及費用","SSCS 短版與 UES 短版中文版授權確認","預計投稿之研討會或期刊目標","招募限定 18 歲以上大學生","AI 服務廠商、經費與 API 資料保存政策","展區名稱「記憶重構區」與論文用語「認知重構」一致性","系統提示詞與安全規則審閱後凍結版本"]'::jsonb
) ON CONFLICT (id) DO NOTHING;
