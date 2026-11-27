-- Non-destructive migration: link discussions to project phases and track resolution actor/timestamp.
ALTER TABLE public.discussions
  ADD COLUMN IF NOT EXISTS phase_id TEXT REFERENCES public.phases(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolved_by TEXT,
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
