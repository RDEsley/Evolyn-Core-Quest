-- Replace aggregate passive rewards with individually addressable pending leaves.
-- Existing whole balances are copied into pending rows; only fractional progress
-- remains in plant_passive_wallet.accrued_leaves.

create table public.plant_pending_leaves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  user_plant_id uuid not null references public.user_plants (id) on delete cascade,
  tone text not null check (tone in ('common', 'golden')),
  created_at timestamptz not null default now()
);

create index plant_pending_leaves_owner_plant_idx
  on public.plant_pending_leaves (user_id, user_plant_id, created_at, id);

create table public.plant_passive_harvest_executions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  user_plant_id uuid not null references public.user_plants (id) on delete cascade,
  leaf_ids uuid[] not null check (cardinality(leaf_ids) between 1 and 100),
  leaves_awarded integer not null check (leaves_awarded >= 0),
  golden_leaves_awarded integer not null check (golden_leaves_awarded >= 0),
  result_snapshot jsonb not null default '{}'::jsonb,
  harvested_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

alter table public.plant_pending_leaves enable row level security;
alter table public.plant_passive_harvest_executions enable row level security;
revoke all on table public.plant_pending_leaves, public.plant_passive_harvest_executions
  from public, anon, authenticated;
grant all on table public.plant_pending_leaves, public.plant_passive_harvest_executions
  to service_role;

-- Backfill each already-earned whole Leaf exactly once. Golden counts retain their
-- old totals; an incomplete fractional Leaf stays as generation progress.
insert into public.plant_pending_leaves (user_id, user_plant_id, tone, created_at)
select p.user_id, w.user_plant_id,
  case when units.n <= least(floor(w.accrued_leaves)::integer, greatest(0, w.accrued_golden_leaves))
    then 'golden' else 'common' end,
  w.updated_at
from public.plant_passive_wallet w
join public.user_plants p on p.id = w.user_plant_id
cross join lateral generate_series(1, floor(w.accrued_leaves)::integer) as units(n)
where floor(w.accrued_leaves) > 0;

update public.plant_passive_wallet
set accrued_leaves = accrued_leaves - floor(accrued_leaves),
    accrued_golden_leaves = 0,
    updated_at = now()
where accrued_leaves >= 1 or accrued_golden_leaves > 0;

create or replace function public.myplant_home_atomic(p_user_id uuid, p_day_key date)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_species public.plant_species%rowtype;
  v_pot public.plant_pots%rowtype;
  v_plant public.user_plants%rowtype;
  v_settings public.user_plant_settings%rowtype;
  v_daily public.plant_daily_progress%rowtype;
  v_wallet public.plant_passive_wallet%rowtype;
  v_boost public.plant_boost_state%rowtype;
  v_elapsed numeric := 0;
  v_boost_elapsed numeric := 0;
  v_normal_equivalent numeric := 0;
  v_boost_equivalent numeric := 0;
  v_fractional_total numeric := 0;
  v_pending_total integer := 0;
  v_pending_common integer := 0;
  v_pending_golden integer := 0;
  v_new_units integer := 0;
  v_pending_json jsonb := '[]'::jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;
  select * into v_species from public.plant_species where slug = 'sprout_01' and enabled;
  select * into v_pot from public.plant_pots where slug = 'default' and enabled;
  if v_species.id is null or v_pot.id is null then
    raise exception using errcode = 'P0001', message = 'myplant_catalog_missing';
  end if;
  insert into public.user_plant_settings (user_id) values (p_user_id) on conflict do nothing;
  select * into v_settings from public.user_plant_settings where user_id = p_user_id;
  select * into v_plant from public.user_plants where user_id = p_user_id and equipped for update;
  if v_plant.id is null then
    insert into public.user_plants (user_id, species_id, equipped)
      values (p_user_id, v_species.id, true) returning * into v_plant;
  end if;
  if not exists (select 1 from public.user_plant_pots where user_id = p_user_id and equipped) then
    insert into public.user_plant_pots (user_id, pot_id, equipped) values (p_user_id, v_pot.id, true)
      on conflict (user_id, pot_id) do update set equipped = true;
  end if;
  select p.* into v_pot from public.user_plant_pots up join public.plant_pots p on p.id = up.pot_id
    where up.user_id = p_user_id and up.equipped;
  insert into public.plant_daily_progress (user_plant_id, day_key) values (v_plant.id, p_day_key) on conflict do nothing;
  select * into v_daily from public.plant_daily_progress where user_plant_id = v_plant.id and day_key = p_day_key;
  insert into public.plant_passive_wallet (user_plant_id) values (v_plant.id) on conflict do nothing;
  select * into v_wallet from public.plant_passive_wallet where user_plant_id = v_plant.id for update;
  insert into public.plant_boost_state (user_id, user_plant_id, day_key, butterfly_next_check_at)
    values (p_user_id, v_plant.id, p_day_key, now() + interval '15 hours') on conflict (user_id) do nothing;
  select * into v_boost from public.plant_boost_state where user_id = p_user_id for update;
  if v_boost.day_key <> p_day_key then
    update public.plant_boost_state set day_key = p_day_key, free_used = false, rewarded_ads_used = 0, updated_at = now()
      where user_id = p_user_id returning * into v_boost;
  end if;

  if not v_boost.butterfly_available and v_boost.butterfly_next_check_at <= now() then
    if pg_catalog.random() < 0.10 then
      update public.plant_boost_state set butterfly_available = true, updated_at = now()
        where user_id = p_user_id returning * into v_boost;
    else
      update public.plant_boost_state set butterfly_next_check_at = now() + interval '15 hours', updated_at = now()
        where user_id = p_user_id returning * into v_boost;
    end if;
  end if;

  select count(*)::integer into v_pending_total
  from public.plant_pending_leaves where user_plant_id = v_plant.id;
  v_elapsed := greatest(0, extract(epoch from (now() - v_wallet.last_generation_at)));
  v_boost_elapsed := case when v_boost.boost_until is not null and v_boost.boost_until > v_wallet.last_generation_at
    then greatest(0, extract(epoch from (least(now(), v_boost.boost_until) - v_wallet.last_generation_at))) else 0 end;
  v_normal_equivalent := (v_elapsed / 86400) * v_species.passive_leaves_per_day;
  -- The existing boost remains a 3x total generation rate for its active window.
  v_boost_equivalent := (v_boost_elapsed / 86400) * v_species.passive_leaves_per_day * 2;
  v_fractional_total := greatest(0, v_wallet.accrued_leaves + v_normal_equivalent + v_boost_equivalent);
  v_new_units := least(
    greatest(0, v_species.passive_cap_leaves - v_pending_total),
    floor(v_fractional_total)::integer
  );

  if v_new_units > 0 then
    insert into public.plant_pending_leaves (user_id, user_plant_id, tone)
    select p_user_id, v_plant.id,
      case when pg_catalog.random() < 0.01 then 'golden' else 'common' end
    from generate_series(1, v_new_units);
    v_pending_total := v_pending_total + v_new_units;
  end if;

  update public.plant_passive_wallet set
    accrued_leaves = case
      when v_pending_total >= v_species.passive_cap_leaves then 0
      else v_fractional_total - floor(v_fractional_total)
    end,
    accrued_golden_leaves = 0,
    last_generation_at = now(),
    updated_at = now()
  where user_plant_id = v_plant.id returning * into v_wallet;

  select count(*) filter (where tone = 'common')::integer,
         count(*) filter (where tone = 'golden')::integer,
         coalesce(jsonb_agg(jsonb_build_object('id', id, 'tone', tone, 'created_at', created_at)
           order by created_at, id), '[]'::jsonb)
  into v_pending_common, v_pending_golden, v_pending_json
  from public.plant_pending_leaves where user_plant_id = v_plant.id;
  v_pending_total := v_pending_common + v_pending_golden;

  return jsonb_build_object(
    'plant_id', v_plant.id, 'species', v_species.slug, 'pot', v_pot.slug, 'growth_day', v_plant.growth_day,
    'total_water_ml', v_plant.total_water_ml, 'planted_at', v_plant.planted_at,
    'today', jsonb_build_object('day_key', p_day_key, 'water_ml', v_daily.water_ml, 'goal_ml', v_settings.daily_water_goal_ml,
      'percent', least(1, v_daily.water_ml::numeric / v_settings.daily_water_goal_ml), 'growth_awarded', v_daily.growth_awarded),
    'passive', jsonb_build_object('accrued_leaves', v_pending_common,
      'accrued_golden_leaves', v_pending_golden, 'accrued_total', v_pending_total,
      'pending_leaves', v_pending_json,
      'cap', v_species.passive_cap_leaves, 'claimable', v_pending_total > 0, 'last_generation_at', v_wallet.last_generation_at),
    'boost', jsonb_build_object('active', coalesce(v_boost.boost_until > now(), false), 'boost_until', v_boost.boost_until,
      'multiplier', case when v_boost.boost_until > now() then 3 else 1 end, 'free_used_today', v_boost.free_used,
      'rewarded_ads_used', v_boost.rewarded_ads_used, 'rewarded_ads_remaining', 3 - v_boost.rewarded_ads_used,
      'rewarded_ads_available', false, 'butterfly_available', v_boost.butterfly_available,
      'butterfly_next_check_at', v_boost.butterfly_next_check_at, 'golden_bonus_pp', 0)
  );
end;
$$;

-- Keep the old all-at-once endpoint usable for already-open clients. It now claims
-- pending rows transactionally, so it cannot double-pay rows harvested elsewhere.
create or replace function public.claim_myplant_passive_atomic(p_user_id uuid, p_day_key date, p_idempotency_key uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_existing public.plant_passive_claim_executions%rowtype;
  v_plant public.user_plants%rowtype;
  v_wallet public.plant_passive_wallet%rowtype;
  v_common integer := 0;
  v_golden integer := 0;
  v_grant jsonb := '{}'::jsonb;
  v_result jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_existing from public.plant_passive_claim_executions
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then return v_existing.result_snapshot || jsonb_build_object('status', 'already_claimed'); end if;

  perform public.myplant_home_atomic(p_user_id, p_day_key);
  select * into v_plant from public.user_plants where user_id = p_user_id and equipped for update;
  if v_plant.id is null then raise exception using errcode = 'P0001', message = 'plant_missing'; end if;
  select * into v_wallet from public.plant_passive_wallet where user_plant_id = v_plant.id for update;

  select count(*) filter (where tone = 'common')::integer,
         count(*) filter (where tone = 'golden')::integer
  into v_common, v_golden
  from public.plant_pending_leaves where user_plant_id = v_plant.id;
  delete from public.plant_pending_leaves where user_plant_id = v_plant.id;

  if v_common + v_golden > 0 then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_common, v_golden, 0, null);
  end if;
  v_result := jsonb_build_object('status', 'claimed', 'leaves', v_common, 'golden_leaves', v_golden, 'grant', v_grant);
  insert into public.plant_passive_claim_executions(user_id, idempotency_key, user_plant_id, leaves_awarded, golden_leaves_awarded, result_snapshot)
  values (p_user_id, p_idempotency_key, v_plant.id, v_common, v_golden, v_result);
  return v_result;
end;
$$;

create or replace function public.harvest_myplant_pending_leaves_atomic(
  p_user_id uuid,
  p_day_key date,
  p_leaf_ids uuid[],
  p_idempotency_key uuid
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_existing public.plant_passive_harvest_executions%rowtype;
  v_plant public.user_plants%rowtype;
  v_selected_ids uuid[];
  v_requested_count integer;
  v_unique_count integer;
  v_common integer := 0;
  v_golden integer := 0;
  v_grant jsonb := '{}'::jsonb;
  v_result jsonb;
  v_deleted integer := 0;
begin
  if p_user_id is null or p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'invalid_harvest_request';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_existing from public.plant_passive_harvest_executions
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then return v_existing.result_snapshot || jsonb_build_object('status', 'already_claimed'); end if;

  if p_leaf_ids is null or cardinality(p_leaf_ids) < 1 or cardinality(p_leaf_ids) > 100
     or exists (select 1 from unnest(p_leaf_ids) as requested(id) where requested.id is null) then
    raise exception using errcode = '22023', message = 'invalid_harvest_request';
  end if;
  select count(distinct requested.id)::integer into v_unique_count
  from unnest(p_leaf_ids) as requested(id);
  if v_unique_count <> cardinality(p_leaf_ids) then
    raise exception using errcode = '22023', message = 'duplicate_harvest_leaf';
  end if;

  perform public.myplant_home_atomic(p_user_id, p_day_key);
  select * into v_plant from public.user_plants where user_id = p_user_id and equipped for update;
  if v_plant.id is null then raise exception using errcode = 'P0001', message = 'plant_missing'; end if;

  with selected as (
    select id, tone
    from public.plant_pending_leaves
    where user_id = p_user_id and user_plant_id = v_plant.id and id = any(p_leaf_ids)
    order by id
    for update
  )
  select count(*)::integer,
         count(*) filter (where tone = 'common')::integer,
         count(*) filter (where tone = 'golden')::integer,
         coalesce(array_agg(id order by id), '{}'::uuid[])
  into v_requested_count, v_common, v_golden, v_selected_ids
  from selected;
  if v_requested_count <> cardinality(p_leaf_ids) then
    raise exception using errcode = 'P0001', message = 'pending_leaf_unavailable';
  end if;

  delete from public.plant_pending_leaves
  where user_id = p_user_id and user_plant_id = v_plant.id and id = any(v_selected_ids);
  get diagnostics v_deleted = row_count;
  if v_deleted <> v_requested_count then
    raise exception using errcode = '40001', message = 'pending_leaf_changed';
  end if;

  v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_common, v_golden, 0, null);
  v_result := jsonb_build_object('status', 'claimed', 'leaves', v_common,
    'golden_leaves', v_golden, 'claimed_leaf_ids', v_selected_ids, 'grant', v_grant);
  insert into public.plant_passive_harvest_executions(
    user_id, idempotency_key, user_plant_id, leaf_ids, leaves_awarded,
    golden_leaves_awarded, result_snapshot
  ) values (
    p_user_id, p_idempotency_key, v_plant.id, v_selected_ids, v_common,
    v_golden, v_result
  );
  return v_result;
end;
$$;

revoke all on function public.myplant_home_atomic(uuid, date) from public, anon, authenticated;
revoke all on function public.claim_myplant_passive_atomic(uuid, date, uuid) from public, anon, authenticated;
revoke all on function public.harvest_myplant_pending_leaves_atomic(uuid, date, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.myplant_home_atomic(uuid, date) to service_role;
grant execute on function public.claim_myplant_passive_atomic(uuid, date, uuid) to service_role;
grant execute on function public.harvest_myplant_pending_leaves_atomic(uuid, date, uuid[], uuid) to service_role;
