-- Preferred unit for showing and entering liquid volumes.
--
-- null keeps today's behavior (each product and ingredient uses its own unit).
-- 'ml' or 'fl_oz' overrides it across the app for this person only; stored
-- quantities are always kept in millilitres.
alter table public.user_preferences
  add column volume_unit text
    check (volume_unit is null or volume_unit in ('ml', 'fl_oz'));
