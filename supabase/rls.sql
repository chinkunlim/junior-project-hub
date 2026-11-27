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
