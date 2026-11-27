-- Non-destructive migration: SECURITY DEFINER RPCs for whitelisted acknowledgements and advisor reviews (Refs: ISSUE-001).

CREATE OR REPLACE FUNCTION public.acknowledge_item(p_entity TEXT, p_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := public.current_user_email();
  v_name TEXT;
  v_title TEXT;
BEGIN
  IF NOT public.is_whitelisted_user() OR v_email = '' THEN
    RAISE EXCEPTION 'Unauthorized: active whitelisted member required';
  END IF;

  SELECT coalesce(display_name, v_email) INTO v_name
  FROM public.member_profiles
  WHERE lower(email) = v_email AND is_active = true
  LIMIT 1;

  IF p_entity = 'announcements' THEN
    UPDATE public.announcements
    SET acknowledged_by = array_append(acknowledged_by, v_email)
    WHERE id::text = p_id AND NOT (v_email = ANY(acknowledged_by))
    RETURNING title INTO v_title;
  ELSIF p_entity = 'meeting_notes' THEN
    UPDATE public.meeting_notes
    SET acknowledged_by = array_append(acknowledged_by, v_email)
    WHERE id::text = p_id AND NOT (v_email = ANY(acknowledged_by))
    RETURNING title INTO v_title;
  ELSE
    RAISE EXCEPTION 'Invalid target entity for acknowledge_item: %', p_entity;
  END IF;

  IF v_title IS NOT NULL THEN
    INSERT INTO public.audit_logs (actor_email, actor_name, module, action, target_id, target_title, summary)
    VALUES (v_email, coalesce(v_name, v_email), p_entity, 'acknowledge', p_id, v_title, coalesce(v_name, v_email) || ' 已詳閱確認「' || v_title || '」');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_advisor_review(p_entity TEXT, p_id TEXT, p_status TEXT, p_note TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := public.current_user_email();
  v_name TEXT;
  v_role TEXT;
  v_title TEXT;
BEGIN
  SELECT role, coalesce(display_name, v_email) INTO v_role, v_name
  FROM public.member_profiles
  WHERE lower(email) = v_email AND is_active = true
  LIMIT 1;

  IF v_role NOT IN ('advisor', 'admin') THEN
    RAISE EXCEPTION 'Unauthorized: advisor or admin role required';
  END IF;
  IF p_status NOT IN ('approved', 'changes_requested', 'pending') THEN
    RAISE EXCEPTION 'Invalid review status: %', p_status;
  END IF;

  IF p_entity = 'phases' THEN
    UPDATE public.phases
    SET advisor_review_status = p_status, advisor_review_note = coalesce(trim(p_note), '')
    WHERE id::text = p_id
    RETURNING title INTO v_title;
  ELSIF p_entity = 'meeting_notes' THEN
    UPDATE public.meeting_notes
    SET advisor_review_status = p_status, advisor_review_note = coalesce(trim(p_note), '')
    WHERE id::text = p_id
    RETURNING title INTO v_title;
  ELSE
    RAISE EXCEPTION 'Invalid target entity for submit_advisor_review: %', p_entity;
  END IF;

  IF v_title IS NOT NULL THEN
    INSERT INTO public.audit_logs (actor_email, actor_name, module, action, target_id, target_title, summary)
    VALUES (v_email, coalesce(v_name, v_email), p_entity, 'advisor_review', p_id, v_title, coalesce(v_name, v_email) || ' 審閱「' || v_title || '」：' || p_status);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.acknowledge_item(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.acknowledge_item(TEXT, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.submit_advisor_review(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_advisor_review(TEXT, TEXT, TEXT, TEXT) TO authenticated;
