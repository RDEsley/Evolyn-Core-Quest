-- Keep successful hydration and its active-day record in one database transaction.
create or replace function public.water_myplant_atomic(
  p_user_id uuid,
  p_day_key date,
  p_amount_ml integer,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_home jsonb;
  v_plant public.user_plants%rowtype;
  v_settings public.user_plant_settings%rowtype;
  v_daily public.plant_daily_progress%rowtype;
  v_existing public.plant_water_logs%rowtype;
  v_growth boolean := false;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  v_home := public.myplant_home_atomic(p_user_id, p_day_key);

  select * into v_settings from public.user_plant_settings where user_id = p_user_id for update;
  if p_amount_ml not in (150, 200, 250, 300, 350, 500)
     or p_amount_ml <> v_settings.cup_size_ml then
    raise exception using errcode = '22023', message = 'water_amount_must_match_configured_cup';
  end if;

  select * into v_existing from public.plant_water_logs
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.amount_ml <> p_amount_ml then
      raise exception using errcode = '23505', message = 'idempotency_key_reused_with_different_amount';
    end if;
    perform public.record_valid_daily_action_with_status(p_user_id, 'myplant_watered', pg_catalog.now());
    return jsonb_build_object('status', 'already_applied', 'amount_ml', v_existing.amount_ml,
      'growth_advanced', v_existing.growth_advanced);
  end if;

  select * into v_plant from public.user_plants where user_id = p_user_id and equipped for update;
  select * into v_daily from public.plant_daily_progress
  where user_plant_id = v_plant.id and day_key = p_day_key for update;

  v_daily.water_ml := v_daily.water_ml + p_amount_ml;
  if not v_daily.growth_awarded
     and v_daily.water_ml >= pg_catalog.ceil(v_settings.daily_water_goal_ml * 0.8) then
    v_daily.growth_awarded := true;
    if v_plant.growth_day < 30 then
      v_growth := true;
      v_plant.growth_day := v_plant.growth_day + 1;
    end if;
  end if;

  update public.plant_daily_progress set
    water_ml = v_daily.water_ml,
    growth_awarded = v_daily.growth_awarded,
    growth_awarded_at = case when v_daily.growth_awarded and growth_awarded_at is null then pg_catalog.now() else growth_awarded_at end,
    updated_at = pg_catalog.now()
  where user_plant_id = v_plant.id and day_key = p_day_key;

  update public.user_plants set
    growth_day = v_plant.growth_day,
    total_water_ml = total_water_ml + p_amount_ml,
    last_watered_at = pg_catalog.now(),
    updated_at = pg_catalog.now()
  where id = v_plant.id;

  insert into public.plant_water_logs (
    user_id, user_plant_id, day_key, amount_ml, idempotency_key, growth_advanced
  ) values (p_user_id, v_plant.id, p_day_key, p_amount_ml, p_idempotency_key, v_growth);

  perform public.record_valid_daily_action_with_status(p_user_id, 'myplant_watered', pg_catalog.now());

  return jsonb_build_object('status', 'watered', 'amount_ml', p_amount_ml,
    'growth_advanced', v_growth);
end;
$$;

revoke all on function public.water_myplant_atomic(uuid, date, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.water_myplant_atomic(uuid, date, integer, uuid)
  to service_role;
