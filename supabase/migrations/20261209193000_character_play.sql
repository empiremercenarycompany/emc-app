-- Table card for play at the table.
-- Additive. A null card keeps the formulas and empty trackers.
-- Do not apply this file to a hosted database from CI.

alter table public.characters
  add column if not exists play jsonb;

comment on column public.characters.play is
  'Table card: current and temporary hit points, hit dice left, death saves, conditions, exhaustion, inspiration, coins, gear, and weapon picks. Null uses the formulas and empty trackers.';

grant update (play) on public.characters to authenticated;
