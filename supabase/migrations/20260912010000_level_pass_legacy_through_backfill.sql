-- Level Pass V2: backfill determinístico de level_pass_legacy_through.
-- Espelha shared/types/xp-level.ts (xpRequiredForNextLevel / xpLevelFromTotal).
-- Idempotente: não reduz watermark já preenchido; null → nível atual da conta.
-- Novos perfis: default 0 (sem grandfather).

create or replace function public.evolyn_xp_required_for_next_level(p_level integer)
returns bigint
language sql
immutable
as $$
  with recursive levels as (
    select 1 as level, 100::bigint as xp_to_next
    union all
    select
      level + 1,
      xp_to_next + (50 * (floor(level::numeric / 10) + 1))::bigint
    from levels
    where level < 250
  )
  select xp_to_next
  from levels
  where level = greatest(1, least(250, p_level));
$$;

create or replace function public.evolyn_xp_level_from_total(p_total bigint)
returns integer
language plpgsql
immutable
as $$
declare
  v_level integer := 1;
  v_remaining bigint := greatest(0, coalesce(p_total, 0));
  v_req bigint;
begin
  while v_level < 250 loop
    v_req := public.evolyn_xp_required_for_next_level(v_level);
    exit when v_remaining < v_req;
    v_remaining := v_remaining - v_req;
    v_level := v_level + 1;
  end loop;
  return v_level;
end;
$$;

comment on function public.evolyn_xp_level_from_total(bigint) is
  'Equivalente canônico a shared/types/xp-level xpLevelFromTotal — usado no backfill Level Pass V2.';

-- Backfill: só null. Nunca rebaixa valor já gravado.
update public.profiles
set level_pass_legacy_through = public.evolyn_xp_level_from_total(
  greatest(0, coalesce((gamificacao->>'nivel_xp')::bigint, 0))
)
where level_pass_legacy_through is null;

-- Novos usuários: sem grandfather.
alter table public.profiles
  alter column level_pass_legacy_through set default 0;

-- Materializa 0 onde ainda null (defesa).
update public.profiles
set level_pass_legacy_through = 0
where level_pass_legacy_through is null;

revoke all on function public.evolyn_xp_required_for_next_level(integer) from public, anon, authenticated;
revoke all on function public.evolyn_xp_level_from_total(bigint) from public, anon, authenticated;
grant execute on function public.evolyn_xp_required_for_next_level(integer) to service_role;
grant execute on function public.evolyn_xp_level_from_total(bigint) to service_role;
