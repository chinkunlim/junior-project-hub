-- 010_phase_checklists_order.sql
-- Adds order_index to phase_checklists so checklist items can be reordered persistently.

ALTER TABLE public.phase_checklists
  ADD COLUMN IF NOT EXISTS order_index INT NOT NULL DEFAULT 0;
