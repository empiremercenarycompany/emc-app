-- Alias-aware squad matching for locked prep intake.
-- Additive. Not applied to a hosted project by this change.
-- Apply this migration before relying on the new aliases in production.

create table if not exists public.dm_squad_aliases (
  squad_code text not null,
  alias_key text not null,
  primary key (squad_code, alias_key),
  unique (alias_key)
);

comment on table public.dm_squad_aliases is
  'Normalized prep-intake squad aliases. squad_code is the short code. alias_key is lowercase letters and digits only.';

alter table public.dm_squad_aliases enable row level security;

create policy dm_squad_aliases_none on public.dm_squad_aliases
  for select to authenticated using (false);

revoke all on table public.dm_squad_aliases from public, anon, authenticated, service_role;

insert into public.dm_squad_aliases (squad_code, alias_key) values
  ('rbm', 'rbm'),
  ('rbm', 'rbms'),
  ('rbm', 'redbullmonstersquad'),
  ('rbm', 'redbullmonster'),
  ('rbm', 'redbull'),
  ('ccc', 'ccc'),
  ('ccc', 'coldcutcrew'),
  ('ccc', 'coldcut')
on conflict (alias_key) do update
set squad_code = excluded.squad_code;

create or replace function public.dm_squad_name_key(p_name text)
returns text
language sql
immutable
as $$
  select nullif(regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '', 'g'), '');
$$;

create or replace function public.dm_squad_canonical_code(p_name text)
returns text
language plpgsql
stable
set search_path = public
as $$
declare
  v_key text;
  v_stripped text;
  v_code text;
begin
  v_key := public.dm_squad_name_key(p_name);
  if v_key is null then
    return null;
  end if;

  select a.squad_code into v_code
  from public.dm_squad_aliases a
  where a.alias_key = v_key;
  if v_code is not null then
    return v_code;
  end if;

  v_stripped := nullif(regexp_replace(v_key, 'squad$', ''), '');
  if v_stripped is not null and v_stripped <> v_key then
    select a.squad_code into v_code
    from public.dm_squad_aliases a
    where a.alias_key = v_stripped;
    if v_code is not null then
      return v_code;
    end if;
    return v_stripped;
  end if;

  return v_key;
end;
$$;

create or replace function public.dm_squad_name_matches(p_squad_name text, p_query text)
returns boolean
language sql
stable
set search_path = public
as $$
  select public.dm_squad_canonical_code(p_squad_name) is not null
    and public.dm_squad_canonical_code(p_squad_name) = public.dm_squad_canonical_code(p_query);
$$;

revoke all on function public.dm_squad_name_key(text) from public, anon, authenticated;
revoke all on function public.dm_squad_canonical_code(text) from public, anon, authenticated;
revoke all on function public.dm_squad_name_matches(text, text) from public, anon, authenticated;
