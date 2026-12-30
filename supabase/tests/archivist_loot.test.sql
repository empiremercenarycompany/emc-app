-- Session loot review. Disposable database only.

insert into auth.users (id, email) values
  ('8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a81', 'loot-player@example.test'),
  ('8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a82', 'loot-dm@example.test'),
  ('8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a83', 'loot-curator@example.test'),
  ('8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a84', 'loot-admin@example.test');

select set_config('emc.profile_admin', 'on', false);
update public.profiles set app_role = 'dm' where id = '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a82';
update public.profiles set app_role = 'curator' where id = '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a83';
update public.profiles set app_role = 'admin' where id = '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a84';
select set_config('emc.profile_admin', 'off', false);

select set_config('request.jwt.claim.sub', '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a81', false);
set role authenticated;
select public.create_character('Loot', 'Player', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;
update public.characters set name = 'Loot Player' where user_id = '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a81';

-- A player cannot stage, see, or approve loot.
select set_config('request.jwt.claim.sub', '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a81', false);
set role authenticated;
do $$
declare v_failed boolean := false;
begin
  begin
    perform public.stage_loot_batch('{"session_slug":"x","session_date":"2026-12-19","title":"x","lines":[]}'::jsonb);
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'player staged loot'; end if;
  v_failed := false;
  begin
    perform public.operator_stage_loot_batch('{"session_slug":"x","session_date":"2026-12-19","title":"x","lines":[]}'::jsonb);
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'player called operator staging'; end if;
  if (select count(*) from public.loot_batches) <> 0 then raise exception 'player can read loot batches'; end if;
end $$;
reset role;

-- A curator cannot review loot. /dm is DM and admin only.
select set_config('request.jwt.claim.sub', '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a83', false);
set role authenticated;
do $$
declare v_failed boolean := false;
begin
  begin
    perform public.stage_loot_batch('{"session_slug":"curator-x","session_date":"2026-12-19","title":"x","lines":[]}'::jsonb);
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'curator staged loot'; end if;
  if (select count(*) from public.loot_batches) <> 0 then raise exception 'curator can read loot batches'; end if;
end $$;
reset role;

-- An operator with database access can stage, and cannot approve.
select set_config('request.jwt.claim.sub', '', false);
select public.operator_stage_loot_batch($json$
{
  "session_slug": "operator-session",
  "session_date": "2026-12-12",
  "title": "Operator session",
  "lines": [
    {"line_key": "01", "kind": "item", "item_name": "Operator rope", "quantity": 1, "owner_type": "company"}
  ]
}
$json$::jsonb);

do $$
declare
  v_batch uuid;
  v_failed boolean := false;
begin
  select id into v_batch from public.loot_batches where session_slug = 'operator-session';
  if v_batch is null then raise exception 'operator staging did not write a batch'; end if;
  begin
    perform public.approve_loot_batch(v_batch);
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'operator approved loot'; end if;
  if (select status from public.loot_batches where id = v_batch) <> 'pending' then
    raise exception 'operator approval changed the batch';
  end if;
  if exists (
    select 1 from public.character_items ci join public.content_items i on i.id = ci.item_id
    where i.name = 'Operator rope'
  ) then
    raise exception 'operator staging wrote inventory';
  end if;
end $$;

-- The DM stages a session.
select set_config('request.jwt.claim.sub', '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a82', false);
set role authenticated;
select public.stage_loot_batch($json$
{
  "session_slug": "test-session",
  "session_date": "2026-12-19",
  "title": "Test session",
  "lines": [
    {"line_key": "01", "kind": "item", "item_name": "Test cane blade", "quantity": 1, "owner_type": "company",
     "award_quote": "Take the blade.", "award_time": "1:02:00",
     "acceptance_quote": "I have it.", "acceptance_time": "1:02:10",
     "image_url": "https://example.test/cane-blade.png",
     "dndbeyond_url": "https://www.dndbeyond.com/equipment/fictional-cane-blade",
     "dndbeyond_kind": "homebrew"},
    {"line_key": "02", "kind": "coin", "sp": 10, "owner_type": "character", "character_name": "Loot Player"},
    {"line_key": "03", "kind": "item", "item_name": "Mystery chest", "owner_type": "unassigned"},
    {"line_key": "04", "kind": "item", "item_name": "Skipped thing", "owner_type": "unassigned", "decision": "skip"},
    {"line_key": "05", "kind": "item", "item_name": "Unknown owner name", "owner_type": "character", "character_name": "Nobody Here"}
  ]
}
$json$::jsonb);

do $$
declare
  v_batch uuid;
  v_failed boolean := false;
  v_applied int;
  v_char uuid;
  v_line uuid;
  v_kept uuid;
begin
  select id into v_batch from public.loot_batches where session_slug = 'test-session';
  select id into v_char from public.characters where name = 'Loot Player';
  select id into v_kept from public.loot_lines where batch_id = v_batch and line_key = '01';

  if (select count(*) from public.loot_lines where batch_id = v_batch) <> 5 then
    raise exception 'expected 5 staged lines';
  end if;
  if (select owner_type from public.loot_lines where line_key = '05' and batch_id = v_batch) <> 'unassigned' then
    raise exception 'unknown character name should stage as unassigned';
  end if;
  if (select character_id from public.loot_lines where line_key = '02' and batch_id = v_batch) <> v_char then
    raise exception 'character name was not resolved';
  end if;
  if (select award_quote from public.loot_lines where batch_id = v_batch and line_key = '01') <> 'Take the blade.' then
    raise exception 'award quote was not staged';
  end if;

  v_failed := false;
  begin
    perform public.stage_loot_batch('{"session_slug":"bad-http","session_date":"2026-12-19","title":"Bad","lines":[
      {"line_key":"01","kind":"item","item_name":"Bad image","image_url":"http://example.test/x.png"}
    ]}'::jsonb);
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'http image url should fail'; end if;

  v_failed := false;
  begin
    perform public.stage_loot_batch('{"session_slug":"bad-beyond","session_date":"2026-12-19","title":"Bad","lines":[
      {"line_key":"01","kind":"item","item_name":"Bad beyond","dndbeyond_url":"https://example.test/item","dndbeyond_kind":"official"}
    ]}'::jsonb);
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'non dndbeyond url should fail'; end if;

  -- Re-staging a pending batch replaces lines and keeps stable ids for the same line_key.
  perform public.stage_loot_batch('{"session_slug":"test-session","session_date":"2026-12-19","title":"Test session","lines":[
    {"line_key": "01", "kind": "item", "item_name": "Test cane blade", "quantity": 1, "owner_type": "company",
     "award_quote": "Take the blade.", "award_time": "1:02:00",
     "acceptance_quote": "I have it.", "acceptance_time": "1:02:10",
     "image_url": "https://example.test/cane-blade.png",
     "dndbeyond_url": "https://www.dndbeyond.com/equipment/fictional-cane-blade",
     "dndbeyond_kind": "homebrew"},
    {"line_key": "02", "kind": "coin", "sp": 10, "owner_type": "character", "character_name": "Loot Player"},
    {"line_key": "03", "kind": "item", "item_name": "Mystery chest", "owner_type": "unassigned"},
    {"line_key": "04", "kind": "item", "item_name": "Skipped thing", "owner_type": "unassigned", "decision": "skip"}
  ]}'::jsonb);
  if (select count(*) from public.loot_lines where batch_id = v_batch) <> 4 then
    raise exception 're-stage duplicated lines';
  end if;
  if (select id from public.loot_lines where batch_id = v_batch and line_key = '01') <> v_kept then
    raise exception 're-stage changed a stable line id';
  end if;

  -- Approval is blocked while an included line has no owner.
  begin
    perform public.approve_loot_batch(v_batch);
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'approval should wait for owners'; end if;
  if exists (
    select 1 from public.character_items ci join public.content_items i on i.id = ci.item_id
    where i.name in ('Test cane blade', 'Mystery chest', 'Skipped thing')
  ) then raise exception 'blocked approval wrote items'; end if;

  perform public.set_loot_line(
    (select id from public.loot_lines where batch_id = v_batch and line_key = '03'),
    'character', v_char, null, 'include',
    'Keep the chest.', '1:40:00', 'Mine.', '1:40:12',
    'https://example.test/mystery-chest.png',
    'https://www.dndbeyond.com/magic-items/fictional-mystery-chest',
    'official'
  );

  v_applied := public.approve_loot_batch(v_batch);
  if v_applied <> 3 then raise exception 'expected 3 applied lines, got %', v_applied; end if;

  if not exists (
    select 1 from public.character_items ci join public.content_items i on i.id = ci.item_id
    where i.name = 'Test cane blade' and ci.owner_type = 'company'
  ) then raise exception 'company item not granted'; end if;
  if not exists (
    select 1 from public.character_items ci join public.content_items i on i.id = ci.item_id
    where i.name = 'Mystery chest' and ci.character_id = v_char
  ) then raise exception 'character item not granted'; end if;
  if (select sp from public.coin_balance(v_char)) <> 10 then raise exception 'coins not recorded'; end if;
  if (select play ->> 'sp' from public.characters where id = v_char) <> '10' then raise exception 'sheet coins not updated'; end if;
  if exists (select 1 from public.content_items where name = 'Skipped thing') then raise exception 'skipped line was applied'; end if;

  if (select ledger_row ->> 'tab' from public.loot_lines where batch_id = v_batch and line_key = '01') <> 'Inventory' then
    raise exception 'item ledger row missing';
  end if;
  if (select ledger_row ->> 'line_id' from public.loot_lines where batch_id = v_batch and line_key = '01')
     <> (select id::text from public.loot_lines where batch_id = v_batch and line_key = '01') then
    raise exception 'ledger row missing stable line id';
  end if;
  if (select (ledger_row ->> 'gp-equivalent')::numeric from public.loot_lines where batch_id = v_batch and line_key = '02') <> 1.00 then
    raise exception 'coin ledger row gp-equivalent wrong';
  end if;
  if (select status from public.loot_lines where batch_id = v_batch and line_key = '04') <> 'skipped' then raise exception 'skip not recorded'; end if;
  if (select ledger_item_id from public.character_items ci join public.content_items i on i.id = ci.item_id where i.name = 'Mystery chest')
     <> (select id::text from public.loot_lines where batch_id = v_batch and line_key = '03') then
    raise exception 'character item missing stable ledger id';
  end if;
  if (select award_quote from public.character_items ci join public.content_items i on i.id = ci.item_id where i.name = 'Mystery chest')
     <> 'Keep the chest.' then
    raise exception 'award quote was not kept on the item';
  end if;
  if (select dndbeyond_kind from public.character_items ci join public.content_items i on i.id = ci.item_id where i.name = 'Mystery chest')
     <> 'official' then
    raise exception 'dndbeyond mark was not kept on the item';
  end if;

  -- Second approval changes nothing.
  v_applied := public.approve_loot_batch(v_batch);
  if v_applied <> 0 then raise exception 'second approval applied again'; end if;
  if (
    select count(*) from public.character_items ci join public.content_items i on i.id = ci.item_id
    where i.name in ('Test cane blade', 'Mystery chest')
  ) <> 2 then raise exception 'second approval duplicated items'; end if;
  if (select sp from public.coin_balance(v_char)) <> 10 then raise exception 'second approval duplicated coins'; end if;

  -- Re-staging an approved batch leaves it alone.
  perform public.stage_loot_batch('{"session_slug":"test-session","session_date":"2026-12-19","title":"Test session","lines":[]}'::jsonb);
  if (select count(*) from public.loot_lines where batch_id = v_batch) <> 4 then raise exception 'approved batch was restaged'; end if;

  -- Lines of a reviewed batch cannot be edited.
  v_failed := false;
  begin
    perform public.set_loot_line((select id from public.loot_lines where batch_id = v_batch and line_key = '03'), 'company', null, null, 'skip');
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'reviewed line was editable'; end if;
end $$;
reset role;

-- An admin can stage and approve, including a new catalog name.
select set_config('request.jwt.claim.sub', '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a84', false);
set role authenticated;
select public.stage_loot_batch($json$
{
  "session_slug": "admin-session",
  "session_date": "2026-12-20",
  "title": "Admin session",
  "lines": [
    {"line_key": "01", "kind": "item", "item_name": "Admin lantern", "quantity": 1, "owner_type": "company"}
  ]
}
$json$::jsonb);
do $$
declare
  v_batch uuid;
  v_applied int;
begin
  select id into v_batch from public.loot_batches where session_slug = 'admin-session';
  v_applied := public.approve_loot_batch(v_batch);
  if v_applied <> 1 then raise exception 'admin approval failed'; end if;
  if not exists (
    select 1 from public.character_items ci join public.content_items i on i.id = ci.item_id
    where i.name = 'Admin lantern' and ci.owner_type = 'company'
  ) then raise exception 'admin approval did not grant the item'; end if;
end $$;
reset role;

select set_config('emc.ledger_purge', 'on', false);
delete from public.coin_transactions
where character_id in (
  select id from public.characters where user_id in (
    '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a81',
    '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a82',
    '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a83',
    '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a84'
  )
);
delete from public.inventory_events
where character_id in (
  select id from public.characters where user_id = '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a81'
)
or character_item_id in (
  select ci.id from public.character_items ci
  join public.content_items i on i.id = ci.item_id
  where i.name in ('Test cane blade', 'Mystery chest', 'Admin lantern', 'Operator rope')
);
select set_config('emc.ledger_purge', 'off', false);
delete from public.loot_batches;
delete from public.character_items
where item_id in (
  select id from public.content_items
  where name in ('Test cane blade', 'Mystery chest', 'Admin lantern', 'Operator rope')
);
delete from public.content_items
where name in ('Test cane blade', 'Mystery chest', 'Admin lantern', 'Operator rope', 'Skipped thing');
delete from auth.users
where id in (
  '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a81',
  '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a82',
  '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a83',
  '8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a84'
);

select 'archivist loot review tests passed' as result;
