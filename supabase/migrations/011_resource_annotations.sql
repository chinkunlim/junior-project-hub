-- Migration 011: PDF / resource highlights & notes (`resource_annotations`)
-- Non-destructive incremental migration.

CREATE TABLE IF NOT EXISTS public.resource_annotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id UUID NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL CHECK (page_number >= 1),
  kind TEXT NOT NULL DEFAULT 'highlight' CHECK (kind IN ('highlight', 'note')),
  color TEXT NOT NULL DEFAULT 'yellow',
  quote TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  rects JSONB NOT NULL DEFAULT '[]'::jsonb,
  author_email TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_resource_annotations_resource_page
  ON public.resource_annotations (resource_id, page_number, created_at);

ALTER TABLE public.resource_annotations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS wl_read_resource_annotations ON public.resource_annotations;
CREATE POLICY wl_read_resource_annotations ON public.resource_annotations
  FOR SELECT USING (public.is_whitelisted_user());

DROP POLICY IF EXISTS wl_insert_resource_annotations ON public.resource_annotations;
CREATE POLICY wl_insert_resource_annotations ON public.resource_annotations
  FOR INSERT WITH CHECK (
    public.is_whitelisted_user()
    AND lower(author_email) = lower(public.current_user_email())
  );

DROP POLICY IF EXISTS wl_update_resource_annotations ON public.resource_annotations;
CREATE POLICY wl_update_resource_annotations ON public.resource_annotations
  FOR UPDATE
  USING (
    public.has_permission('resources.manage')
    OR lower(author_email) = lower(public.current_user_email())
  )
  WITH CHECK (
    public.has_permission('resources.manage')
    OR lower(author_email) = lower(public.current_user_email())
  );

DROP POLICY IF EXISTS wl_delete_resource_annotations ON public.resource_annotations;
CREATE POLICY wl_delete_resource_annotations ON public.resource_annotations
  FOR DELETE USING (
    public.has_permission('resources.manage')
    OR lower(author_email) = lower(public.current_user_email())
  );
