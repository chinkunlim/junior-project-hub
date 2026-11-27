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
