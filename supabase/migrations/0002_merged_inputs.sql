-- Keeps track of original list lines folded into another entry,
-- so the "Verificar mi lista" panel can show (and undo) every merge.
alter table public.titles
  add column if not exists merged_inputs jsonb not null default '[]'::jsonb;
