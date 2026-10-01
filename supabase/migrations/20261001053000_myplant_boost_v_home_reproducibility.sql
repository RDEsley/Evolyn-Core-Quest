-- Keep the deployed boost function definition reproducible on clean databases.
-- The original V6 migration is immutable and omitted the v_home declaration.
create or replace function public.activate_myplant_boost_atomic(p_user_id uuid, p_action text, p_idempotency_key uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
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
  if p_action not in ('free', 'butterfly') then raise exception using errcode = '22023', message = 'invalid_boost_action'; end if;
  v_home := public.myplant_home_atomic(p_user_id, (now() at time zone 'America/Sao_Paulo')::date);
  select * into v_boost from public.plant_boost_state where user_id = p_user_id for update;
  select * into v_plant from public.user_plants where user_id = p_user_id and equipped;
  if v_boost.boost_until > now() then
    v_status := 'already_active';
  elsif p_action = 'free' and v_boost.free_used then
    v_status := 'free_already_used';
  elsif p_action = 'butterfly' and not v_boost.butterfly_available then
    v_status := 'butterfly_unavailable';
  else
    v_duration := case when p_action = 'free' then 900 else 300 end;
    update public.plant_boost_state set
      free_used = free_used or p_action = 'free', boost_until = now() + make_interval(secs => v_duration),
      last_source = p_action, butterfly_available = case when p_action = 'butterfly' then false else butterfly_available end,
      butterfly_next_check_at = case when p_action = 'butterfly' then now() + interval '15 hours' else butterfly_next_check_at end,
      updated_at = now() where user_id = p_user_id returning * into v_boost;
  end if;
  v_result := jsonb_build_object('status', v_status, 'boost_until', v_boost.boost_until,
    'active', coalesce(v_boost.boost_until > now(), false), 'multiplier', case when v_boost.boost_until > now() then 3 else 1 end,
    'free_used_today', v_boost.free_used, 'rewarded_ads_used', v_boost.rewarded_ads_used,
    'rewarded_ads_remaining', 3 - v_boost.rewarded_ads_used, 'butterfly_available', v_boost.butterfly_available,
    'butterfly_next_check_at', v_boost.butterfly_next_check_at);
  insert into public.plant_boost_executions(user_id, idempotency_key, user_plant_id, action, day_key, duration_seconds, result_snapshot)
    values (p_user_id, p_idempotency_key, v_plant.id, p_action, (now() at time zone 'America/Sao_Paulo')::date,
      coalesce(v_duration, 0) + 1, v_result);
  return v_result;
end;
$$;

revoke all on function public.activate_myplant_boost_atomic(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.activate_myplant_boost_atomic(uuid, text, uuid) to service_role;
