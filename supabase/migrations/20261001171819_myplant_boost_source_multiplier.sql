-- Existing boosts keep their awarded 3x multiplier. New free boosts use 2x for 900s.
-- Rewarded boosts (3x/300s, at most 3/day) remain service-only; the HTTP endpoint
-- stays unavailable until a provider can verify a completed ad server-side.
alter table public.plant_boost_state
  add column if not exists boost_multiplier smallint not null default 3
  check (boost_multiplier between 1 and 3);

CREATE OR REPLACE FUNCTION public.myplant_home_atomic(p_user_id uuid, p_day_key date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
  -- Each boost retains its server-confirmed multiplier for its complete window.
  v_boost_equivalent := (v_boost_elapsed / 86400) * v_species.passive_leaves_per_day * (v_boost.boost_multiplier - 1);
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
      'multiplier', case when v_boost.boost_until > now() then v_boost.boost_multiplier else 1 end, 'free_used_today', v_boost.free_used,
      'rewarded_ads_used', v_boost.rewarded_ads_used, 'rewarded_ads_remaining', 3 - v_boost.rewarded_ads_used,
      'rewarded_ads_available', false, 'butterfly_available', v_boost.butterfly_available,
      'butterfly_next_check_at', v_boost.butterfly_next_check_at, 'golden_bonus_pp', 0)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.activate_myplant_boost_atomic(p_user_id uuid, p_action text, p_idempotency_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_existing public.plant_boost_executions%rowtype;
  v_home jsonb;
  v_boost public.plant_boost_state%rowtype;
  v_plant public.user_plants%rowtype;
  v_duration integer;
  v_status text := 'activated';
  v_result jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_existing from public.plant_boost_executions where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then return v_existing.result_snapshot || jsonb_build_object('status', 'already_applied'); end if;
  if p_action not in ('free', 'butterfly', 'rewarded') then raise exception using errcode = '22023', message = 'invalid_boost_action'; end if;
  v_home := public.myplant_home_atomic(p_user_id, (now() at time zone 'America/Sao_Paulo')::date);
  select * into v_boost from public.plant_boost_state where user_id = p_user_id for update;
  select * into v_plant from public.user_plants where user_id = p_user_id and equipped;
  if v_boost.boost_until > now() then
    v_status := 'already_active';
  elsif p_action = 'free' and v_boost.free_used then
    v_status := 'free_already_used';
  elsif p_action = 'rewarded' and v_boost.rewarded_ads_used >= 3 then
    v_status := 'rewarded_limit_reached';
  elsif p_action = 'butterfly' and not v_boost.butterfly_available then
    v_status := 'butterfly_unavailable';
  else
    v_duration := case when p_action = 'free' then 900 else 300 end;
    update public.plant_boost_state set
      free_used = free_used or p_action = 'free', boost_until = now() + make_interval(secs => v_duration),
      last_source = p_action, boost_multiplier = case when p_action = 'free' then 2 else 3 end,
      rewarded_ads_used = rewarded_ads_used + case when p_action = 'rewarded' then 1 else 0 end,
      butterfly_available = case when p_action = 'butterfly' then false else butterfly_available end,
      butterfly_next_check_at = case when p_action = 'butterfly' then now() + interval '15 hours' else butterfly_next_check_at end,
      updated_at = now() where user_id = p_user_id returning * into v_boost;
  end if;
  v_result := jsonb_build_object('status', v_status, 'boost_until', v_boost.boost_until,
    'active', coalesce(v_boost.boost_until > now(), false), 'multiplier', case when v_boost.boost_until > now() then v_boost.boost_multiplier else 1 end,
    'free_used_today', v_boost.free_used, 'rewarded_ads_used', v_boost.rewarded_ads_used,
    'rewarded_ads_remaining', 3 - v_boost.rewarded_ads_used, 'butterfly_available', v_boost.butterfly_available,
    'butterfly_next_check_at', v_boost.butterfly_next_check_at);
  insert into public.plant_boost_executions(user_id, idempotency_key, user_plant_id, action, day_key, duration_seconds, result_snapshot)
    values (p_user_id, p_idempotency_key, v_plant.id, p_action, (now() at time zone 'America/Sao_Paulo')::date,
      greatest(1, coalesce(v_duration, 0)), v_result);
  return v_result;
end;
$function$
;

revoke all on function public.myplant_home_atomic(uuid, date) from public, anon, authenticated;
revoke all on function public.activate_myplant_boost_atomic(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.myplant_home_atomic(uuid, date) to service_role;
grant execute on function public.activate_myplant_boost_atomic(uuid, text, uuid) to service_role;
