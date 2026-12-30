-- Sync Growth costs already live in production.
-- Cumulative point_buy_costs for scores 16-20: 12, 15, 19, 23, 28
-- (steps 3, 3, 4, 4, 5). Idempotent. Does not rewrite stored scores.

insert into public.point_buy_costs (score, cost) values
  (16, 12),
  (17, 15),
  (18, 19),
  (19, 23),
  (20, 28)
on conflict (score) do update set cost = excluded.cost;

update public.config_notes
set note = 'Growth raises stop at 20. Character creation still uses the 8 to 15 point-buy table. Costs 16 through 20 are 12, 15, 19, 23, and 28 (steps 3, 3, 4, 4, 5).'
where key = 'point_buy_above_15';
