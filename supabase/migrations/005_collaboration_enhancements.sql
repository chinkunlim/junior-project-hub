-- Non-destructive migration: task dependencies, read acknowledgements, and advisor review queue.
ALTER TABLE public.phases
  ADD COLUMN IF NOT EXISTS advisor_review_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS advisor_review_note TEXT NOT NULL DEFAULT '';

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS blocked_by_task_ids TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS acknowledged_by TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.meeting_notes
  ADD COLUMN IF NOT EXISTS acknowledged_by TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS advisor_review_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS advisor_review_note TEXT NOT NULL DEFAULT '';
