-- Non-destructive migration: allow admins/members with `schedule.manage` permission to add, edit, and delete phase checklist items.
DROP POLICY IF EXISTS wl_manage_phase_chk ON public.phase_checklists;
CREATE POLICY wl_manage_phase_chk ON public.phase_checklists
  FOR ALL
  USING (public.has_permission('schedule.manage'))
  WITH CHECK (public.has_permission('schedule.manage'));
