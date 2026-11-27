-- Non-destructive migration: atomic multi-entity bundle publishing RPC with single-transaction rollback.

CREATE OR REPLACE FUNCTION public.import_publish_bundle(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := public.current_user_email();
  v_name TEXT;
  v_title TEXT := coalesce(nullif(trim(p_payload ->> 'bundle_title'), ''), 'AI 整理批次發佈');
  v_item JSONB;
  v_id UUID;
  v_task_ids TEXT[] := '{}';
  v_ann_ids TEXT[] := '{}';
  v_res_ids TEXT[] := '{}';
  v_meet_count INT := 0;
  v_phase_count INT := 0;
  v_disc_count INT := 0;
  v_evt_count INT := 0;
BEGIN
  IF NOT public.is_whitelisted_user() OR v_email = '' THEN
    RAISE EXCEPTION 'Unauthorized: active whitelisted member required';
  END IF;

  SELECT coalesce(display_name, v_email) INTO v_name
  FROM public.member_profiles
  WHERE lower(email) = v_email AND is_active = true
  LIMIT 1;

  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(p_payload -> 'announcements', '[]'::jsonb)) LOOP
    INSERT INTO public.announcements (title, body, category, is_pinned, author_email, author_name)
    VALUES (trim(v_item ->> 'title'), coalesce(v_item ->> 'body', ''), coalesce(nullif(v_item ->> 'category', ''), '一般通知'), coalesce((v_item ->> 'is_pinned')::boolean, false), v_email, coalesce(v_name, v_email))
    RETURNING id INTO v_id;
    v_ann_ids := array_append(v_ann_ids, v_id::text);
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(p_payload -> 'meeting_notes', '[]'::jsonb)) LOOP
    INSERT INTO public.meeting_notes (meeting_type, title, meeting_date, attendees, summary, advisor_feedback, action_items, created_by)
    VALUES (coalesce(nullif(v_item ->> 'meeting_type', ''), 'team'), trim(v_item ->> 'title'), coalesce(nullif(v_item ->> 'meeting_date', ''), to_char(now(), 'YYYY-MM-DD'))::date, coalesce(ARRAY(SELECT jsonb_array_elements_text(coalesce(v_item -> 'attendees', '[]'::jsonb))), '{}'::text[]), coalesce(v_item ->> 'summary', ''), coalesce(v_item ->> 'advisor_feedback', ''), coalesce(v_item -> 'action_items', '[]'::jsonb), v_email);
    v_meet_count := v_meet_count + 1;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(p_payload -> 'tasks', '[]'::jsonb)) LOOP
    INSERT INTO public.tasks (title, description, status, priority, assignees, due_date, phase_id, tags, created_by)
    VALUES (trim(v_item ->> 'title'), coalesce(v_item ->> 'description', ''), 'todo', coalesce(nullif(v_item ->> 'priority', ''), 'medium'), coalesce(ARRAY(SELECT jsonb_array_elements_text(coalesce(v_item -> 'assignees', '[]'::jsonb))), '{}'::text[]), nullif(v_item ->> 'due_date', '')::date, nullif(v_item ->> 'phase_id', ''), coalesce(ARRAY(SELECT jsonb_array_elements_text(coalesce(v_item -> 'tags', '["AI彙整"]'::jsonb))), ARRAY['AI彙整']), v_email)
    RETURNING id INTO v_id;
    v_task_ids := array_append(v_task_ids, v_id::text);
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(p_payload -> 'phase_updates', '[]'::jsonb)) LOOP
    UPDATE public.phases
    SET start_date = coalesce(nullif(v_item ->> 'start_date', '')::date, start_date),
        end_date = coalesce(nullif(v_item ->> 'end_date', '')::date, end_date),
        blocked = coalesce((v_item ->> 'blocked')::boolean, blocked),
        blocked_reason = coalesce(v_item ->> 'blocked_reason', blocked_reason),
        started_early = coalesce((v_item ->> 'started_early')::boolean, started_early)
    WHERE id = v_item ->> 'phase_id';
    v_phase_count := v_phase_count + 1;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(p_payload -> 'discussions', '[]'::jsonb)) LOOP
    INSERT INTO public.discussions (title, items, phase_id, author_email, status, replies, converted_task_ids)
    VALUES (trim(v_item ->> 'title'), coalesce(ARRAY(SELECT jsonb_array_elements_text(coalesce(v_item -> 'items', '[]'::jsonb))), '{}'::text[]), nullif(v_item ->> 'phase_id', ''), v_email, 'open', '[]'::jsonb, '{}'::text[]);
    v_disc_count := v_disc_count + 1;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(p_payload -> 'resources', '[]'::jsonb)) LOOP
    INSERT INTO public.resources (title, url, category, description, source, added_by)
    VALUES (trim(v_item ->> 'title'), trim(v_item ->> 'url'), coalesce(nullif(v_item ->> 'category', ''), 'other'), coalesce(v_item ->> 'description', ''), 'manual', v_email)
    RETURNING id INTO v_id;
    v_res_ids := array_append(v_res_ids, v_id::text);
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(p_payload -> 'schedule_events', '[]'::jsonb)) LOOP
    INSERT INTO public.schedule_events (id, event_type, title, start_at, end_at, location_or_meet, agenda, status, feedback, checklist)
    VALUES ('evt-' || substr(gen_random_uuid()::text, 1, 8), coalesce(nullif(v_item ->> 'event_type', ''), 'milestone'), trim(v_item ->> 'title'), (v_item ->> 'start_at')::timestamptz, (v_item ->> 'end_at')::timestamptz, coalesce(v_item ->> 'location_or_meet', ''), coalesce(v_item ->> 'agenda', ''), 'upcoming', '', '[]'::jsonb);
    v_evt_count := v_evt_count + 1;
  END LOOP;

  INSERT INTO public.audit_logs (actor_email, actor_name, module, action, target_id, target_title, after_data, summary)
  VALUES (v_email, coalesce(v_name, v_email), 'bundle', 'create', v_title, v_title, jsonb_build_object('tasks', array_length(v_task_ids, 1), 'announcements', array_length(v_ann_ids, 1)), coalesce(v_name, v_email) || ' 透過原子交易匯入 AI 批次發佈包「' || v_title || '」');

  RETURN jsonb_build_object(
    'bundle_title', v_title,
    'announcements', coalesce(array_length(v_ann_ids, 1), 0),
    'meeting_notes', v_meet_count,
    'tasks', coalesce(array_length(v_task_ids, 1), 0),
    'phase_updates', v_phase_count,
    'discussions', v_disc_count,
    'resources', coalesce(array_length(v_res_ids, 1), 0),
    'schedule_events', v_evt_count,
    'created_ids', jsonb_build_object('tasks', to_jsonb(v_task_ids), 'announcements', to_jsonb(v_ann_ids), 'resources', to_jsonb(v_res_ids))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.import_publish_bundle(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.import_publish_bundle(JSONB) TO authenticated;
