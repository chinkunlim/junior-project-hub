-- Non-destructive migration: allow future project phases to be started early for pre-work.
ALTER TABLE public.phases
  ADD COLUMN IF NOT EXISTS started_early BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS started_by TEXT,
  ADD COLUMN IF NOT EXISTS started_at DATE;
