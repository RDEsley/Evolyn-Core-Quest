-- Base única do banco no Neon/Postgres: resultado das migrations históricas em supabase/migrations.
--
-- PostgreSQL database dump
--

-- Dumped from database version 18.7 (Debian 18.7-1.pgdg13+5)
-- Dumped by pg_dump version 18.7 (Debian 18.7-1.pgdg13+5)

SET LOCAL statement_timeout = 0;
SET LOCAL lock_timeout = 0;
SET LOCAL idle_in_transaction_session_timeout = 0;
SET LOCAL client_encoding = 'UTF8';
SET LOCAL standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', true);
SET LOCAL check_function_bodies = false;
SET LOCAL xmloption = content;
SET LOCAL client_min_messages = warning;
SET LOCAL row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

--
-- Name: acknowledge_personal_reminder_delivery(uuid, text, text, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.acknowledge_personal_reminder_delivery(p_user_id uuid, p_reminder_id text, p_scheduled_at text, p_delivered_at timestamp with time zone) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_preferences jsonb;
  v_reminders jsonb;
  v_changed boolean;
begin
  if p_user_id is null or coalesce(p_reminder_id, '') = ''
    or coalesce(p_scheduled_at, '') = '' or p_delivered_at is null then
    return false;
  end if;

  select profile.preferencias
  into v_preferences
  from public.profiles as profile
  where profile.id = p_user_id
  for update;

  if not found or jsonb_typeof(v_preferences -> 'lembretes_personalizados') is distinct from 'array' then
    return false;
  end if;

  select
    coalesce(bool_or(entry.should_disable), false),
    jsonb_agg(
      case when entry.should_disable then
        entry.reminder || jsonb_build_object('enabled', false, 'updatedAt', p_delivered_at)
      else entry.reminder end
      order by entry.ordinality
    )
  into v_changed, v_reminders
  from (
    select reminder, ordinality,
      reminder ->> 'id' = p_reminder_id
      and reminder -> 'enabled' = 'true'::jsonb
      and reminder -> 'schedule' ->> 'kind' = 'once'
      and reminder -> 'schedule' ->> 'at' = p_scheduled_at as should_disable
    from jsonb_array_elements(v_preferences -> 'lembretes_personalizados')
      with ordinality as items(reminder, ordinality)
  ) as entry;

  if not v_changed then
    return false;
  end if;

  update public.profiles
  set preferencias = jsonb_set(v_preferences, '{lembretes_personalizados}', v_reminders)
  where id = p_user_id;
  return true;
end;
$$;

--
-- Name: activate_myplant_boost_atomic(uuid, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.activate_myplant_boost_atomic(p_user_id uuid, p_action text, p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO ''
    AS $$ select public.activate_myplant_boost_v2_atomic(p_user_id,p_action,p_idempotency_key,null,null); $$;

--
-- Name: activate_myplant_boost_v2_atomic(uuid, text, uuid, uuid, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.activate_myplant_boost_v2_atomic(p_user_id uuid, p_action text, p_idempotency_key uuid, p_plant_id uuid, p_revision bigint) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_existing public.plant_boost_executions%rowtype;
  v_home jsonb;
  v_boost public.plant_boost_state%rowtype;
  v_plant public.user_plants%rowtype;
  v_duration integer;
  v_status text := 'activated';
  v_result jsonb;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_existing from public.plant_boost_executions where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then if v_existing.action<>p_action or (p_plant_id is not null and v_existing.user_plant_id<>p_plant_id) then raise exception 'idempotency_payload_changed'; end if; return v_existing.result_snapshot || jsonb_build_object('status', 'already_applied'); end if;
  if p_action not in ('free', 'butterfly', 'rewarded') then raise exception using errcode = '22023', message = 'invalid_boost_action'; end if;
  perform public.myplant_assert_active(p_user_id,p_plant_id,p_revision);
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
$$;

--
-- Name: activate_myplant_species_atomic(uuid, uuid, bigint, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.activate_myplant_species_atomic(p_user_id uuid, p_plant_id uuid, p_revision bigint, p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare v_active uuid; v_old public.user_plants%rowtype; v_target public.user_plants%rowtype;
  v_care public.plant_account_care_days%rowtype; v_op public.plant_collection_operations%rowtype; v_new_revision bigint;
  v_input jsonb:=jsonb_build_object('action','activate','plant_id',p_plant_id,'revision',p_revision); v_result jsonb;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,7319));
  select * into v_op from public.plant_collection_operations where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_op.input<>v_input then raise exception 'idempotency_payload_changed'; end if;
    return v_op.receipt||jsonb_build_object('status','already_applied');
  end if;
  if not(select enabled from public.plant_collection_config where id) then raise exception 'garden_collection_unavailable'; end if;
  v_active:=public.ensure_myplant_initialized_atomic(p_user_id);
  if p_revision is null or p_revision<>(select active_revision from public.plant_collection_state where user_id=p_user_id) then raise exception 'plant_selection_changed'; end if;
  select * into v_target from public.user_plants where user_id=p_user_id and id=p_plant_id for update;
  if not found then raise exception 'plant_not_owned'; end if;
  select * into v_care from public.plant_account_care_days where user_id=p_user_id and day_key=(now() at time zone 'America/Sao_Paulo')::date;
  if v_active<>p_plant_id and v_care.care_plant_id is not null and not v_care.care_completed then raise exception 'daily_care_incomplete'; end if;
  if v_active<>p_plant_id then
    perform public.myplant_home_atomic(p_user_id,(now() at time zone 'America/Sao_Paulo')::date);
    update public.user_plants set equipped=false,active_seconds_total=active_seconds_total+greatest(0,extract(epoch from(now()-active_since))),active_since=null,updated_at=now() where id=v_active;
    update public.user_plants set equipped=true,active_since=now(),updated_at=now() where id=p_plant_id;
    insert into public.plant_passive_wallet(user_plant_id) values(p_plant_id) on conflict(user_plant_id) do update set last_generation_at=now();
    update public.plant_boost_state set user_plant_id=p_plant_id where user_id=p_user_id;
    update public.plant_collection_state set active_revision=active_revision+1 where user_id=p_user_id;
  end if;
  select active_revision into v_new_revision from public.plant_collection_state where user_id=p_user_id;
  v_result:=jsonb_build_object('status','activated','plant_id',p_plant_id,'active_revision',v_new_revision);
  insert into public.plant_collection_operations(user_id,idempotency_key,input,receipt) values(p_user_id,p_idempotency_key,v_input,v_result);
  return v_result;
end $$;

--
-- Name: apply_streak_freeze_protection_atomic(uuid, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.apply_streak_freeze_protection_atomic(p_user_id uuid, p_today date) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_gam jsonb;
  v_pref jsonb;
  v_inv jsonb;
  v_items jsonb;
  v_frozen_dates text[];
  v_missing_dates text[] := array[]::text[];
  v_cursor date := p_today - 1;
  v_inventory_count integer := 0;
  v_remaining integer;
  v_bridge_found boolean := false;
  v_current integer := 0;
  v_preserved integer := 0;
  v_previous integer := 0;
begin
  select
    coalesce(gamificacao, '{}'::jsonb),
    coalesce(preferencias, '{}'::jsonb),
    coalesce(inventario, '{"itens":[]}'::jsonb)
  into v_gam, v_pref, v_inv
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  v_previous := greatest(0, coalesce((v_gam->>'streak_atual')::integer, 0));
  if coalesce((v_pref->>'frozen_streak_auto_usar')::boolean, true) = false then
    return jsonb_build_object('status', 'opt_out', 'consumed', 0, 'previous_streak', v_previous);
  end if;

  select coalesce(array_agg(value order by value), array[]::text[])
  into v_frozen_dates
  from jsonb_array_elements_text(coalesce(v_gam->'streak_congelamentos', '[]'::jsonb));

  select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
  into v_inventory_count
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' in ('frozen_streak', 'energy_drink');

  if v_inventory_count <= 0
    or exists (select 1 from public.active_days where user_id = p_user_id and day_key = p_today - 1)
  then
    return jsonb_build_object('status', 'not_needed', 'consumed', 0, 'previous_streak', v_previous);
  end if;

  for v_guard in 1..365 loop
    if exists (select 1 from public.active_days where user_id = p_user_id and day_key = v_cursor) then
      v_bridge_found := true;
      exit;
    end if;
    if v_cursor::text = any(v_frozen_dates) then
      v_cursor := v_cursor - 1;
      continue;
    end if;
    v_missing_dates := array_append(v_missing_dates, v_cursor::text);
    if cardinality(v_missing_dates) > v_inventory_count then
      return jsonb_build_object('status', 'insufficient', 'consumed', 0, 'previous_streak', v_previous);
    end if;
    v_cursor := v_cursor - 1;
  end loop;

  if not v_bridge_found or cardinality(v_missing_dates) = 0 then
    return jsonb_build_object('status', 'not_needed', 'consumed', 0, 'previous_streak', v_previous);
  end if;

  v_frozen_dates := array(select distinct value from unnest(v_frozen_dates || v_missing_dates) value order by value);
  v_remaining := v_inventory_count - cardinality(v_missing_dates);
  select coalesce(jsonb_agg(item), '[]'::jsonb)
  into v_items
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' not in ('frozen_streak', 'energy_drink');
  if v_remaining > 0 then
    v_items := v_items || jsonb_build_array(
      jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_remaining)
    );
  end if;
  v_inv := jsonb_set(v_inv, '{itens}', v_items, true);

  v_cursor := case
    when exists (select 1 from public.active_days where user_id = p_user_id and day_key = p_today)
      or p_today::text = any(v_frozen_dates) then p_today
    else p_today - 1
  end;
  for v_guard in 1..366 loop
    if exists (select 1 from public.active_days where user_id = p_user_id and day_key = v_cursor) then
      v_current := v_current + 1;
    elsif not (v_cursor::text = any(v_frozen_dates)) then
      exit;
    end if;
    v_cursor := v_cursor - 1;
  end loop;

  v_cursor := p_today - 1;
  for v_guard in 1..366 loop
    if exists (select 1 from public.active_days where user_id = p_user_id and day_key = v_cursor) then
      v_preserved := v_preserved + 1;
    elsif not (v_cursor::text = any(v_frozen_dates)) then
      exit;
    end if;
    v_cursor := v_cursor - 1;
  end loop;

  v_gam := jsonb_set(v_gam, '{streak_congelamentos}', to_jsonb(v_frozen_dates), true);
  v_gam := jsonb_set(v_gam, '{streak_atual}', to_jsonb(v_current), true);
  v_gam := jsonb_set(
    v_gam,
    '{streak_maior}',
    to_jsonb(greatest(coalesce((v_gam->>'streak_maior')::integer, 0), v_current)),
    true
  );
  v_gam := jsonb_set(v_gam, '{streak_freeze_notice_pending}', 'true'::jsonb, true);
  v_gam := jsonb_set(
    v_gam,
    '{streak_freeze_notice}',
    jsonb_build_object(
      'frozen_days', to_jsonb(v_missing_dates),
      'streak_atual', v_preserved,
      'preserved_streak', v_preserved
    ),
    true
  );

  update public.profiles
  set gamificacao = v_gam, inventario = v_inv, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object(
    'status', 'protected',
    'consumed', cardinality(v_missing_dates),
    'frozen_days', to_jsonb(v_missing_dates),
    'previous_streak', v_previous,
    'preserved_streak', v_preserved,
    'streak_atual', v_current,
    'gamificacao', v_gam,
    'inventario', v_inv
  );
end;
$$;

--
-- Name: apply_weekly_streak_protection_atomic(uuid, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.apply_weekly_streak_protection_atomic(p_user_id uuid, p_week_keys text[]) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_gam jsonb;
  v_inv jsonb;
  v_items jsonb;
  v_have integer;
  v_protected jsonb;
  v_new text[];
begin
  select coalesce(gamificacao, '{}'::jsonb), coalesce(inventario, '{"itens":[]}'::jsonb)
  into v_gam, v_inv from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  v_protected := coalesce(v_gam->'semanas_protegidas', '[]'::jsonb);
  select coalesce(array_agg(k), '{}') into v_new from unnest(coalesce(p_week_keys, '{}')) k
  where not v_protected ? k;
  if cardinality(v_new) = 0 then
    return jsonb_build_object('status', 'none', 'protected', v_protected);
  end if;
  select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0) into v_have
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' in ('frozen_streak', 'energy_drink');
  if v_have < cardinality(v_new) then
    return jsonb_build_object('status', 'insufficient', 'protected', v_protected);
  end if;
  select coalesce(jsonb_agg(item), '[]'::jsonb) into v_items
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' not in ('frozen_streak', 'energy_drink');
  if v_have - cardinality(v_new) > 0 then
    v_items := v_items || jsonb_build_array(jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_have - cardinality(v_new)));
  end if;
  v_protected := v_protected || to_jsonb(v_new);
  update public.profiles
  set gamificacao = jsonb_set(v_gam, '{semanas_protegidas}', v_protected, true),
      inventario = jsonb_set(v_inv, '{itens}', v_items, true), updated_at = now()
  where id = p_user_id;
  return jsonb_build_object('status', 'protected', 'protected', v_protected, 'consumed', cardinality(v_new));
end;
$$;

--
-- Name: apply_workout_completion_progression(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.apply_workout_completion_progression(p_user_id uuid, p_workout_history_id uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $_$
declare
  v_history public.workout_history%rowtype;
  v_preferences jsonb;
  v_training_profile jsonb;
  v_plan jsonb;
  v_raw_cycles jsonb;
  v_cycles text[];
  v_completed_cycles jsonb;
  v_all_cycles_done boolean := false;
  v_raw_plan_days jsonb;
  v_completed_plan_days jsonb;
  v_plan_days jsonb;
  v_all_plan_days_done boolean := false;
  v_week integer;
  v_round_completed boolean := false;
begin
  select * into v_history
  from public.workout_history
  where id = p_workout_history_id and usuario_id = p_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'workout_history_not_found';
  end if;

  if v_history.progression_applied_at is not null then
    return pg_catalog.jsonb_build_object(
      'applied', false,
      'round_completed', v_history.progression_round_completed
    );
  end if;

  select preferencias, perfil_treino, plano_treino
  into v_preferences, v_training_profile, v_plan
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'profile_not_found';
  end if;

  v_preferences := case when pg_catalog.jsonb_typeof(v_preferences) = 'object'
    then v_preferences else '{}'::jsonb end;

  if v_history.plano_dia_indice is not null
     and v_training_profile ->> 'escopo' = 'corpo_todo'
     and v_plan is not null
     and pg_catalog.jsonb_typeof(v_plan) = 'object'
     and pg_catalog.jsonb_typeof(v_plan -> 'dias') = 'array' then
    if exists (
      select 1
      from pg_catalog.jsonb_array_elements(v_plan -> 'dias') as day_entry(value)
      where case
        when (day_entry.value ->> 'indice') ~ '^-?\d+$'
          then (day_entry.value ->> 'indice')::integer = v_history.plano_dia_indice
        else false
      end
    ) then
      v_raw_plan_days := case
        when pg_catalog.jsonb_typeof(v_plan -> 'dias_completados_rodada') = 'array'
          then v_plan -> 'dias_completados_rodada'
        else '[]'::jsonb
      end;

      select coalesce(
        pg_catalog.jsonb_agg(pg_catalog.to_jsonb(day_index) order by day_index),
        '[]'::jsonb
      )
      into v_completed_plan_days
      from (
        select distinct item.value::integer as day_index
        from pg_catalog.jsonb_array_elements_text(
          v_raw_plan_days || pg_catalog.jsonb_build_array(v_history.plano_dia_indice)
        ) as item(value)
        where item.value ~ '^-?\d+$'
      ) as normalized_days;

      select pg_catalog.jsonb_array_length(v_plan -> 'dias') > 0
        and not exists (
          select 1
          from pg_catalog.jsonb_array_elements(v_plan -> 'dias') as day_entry(value)
          where case
            when (day_entry.value ->> 'indice') ~ '^-?\d+$'
              then not (v_completed_plan_days @> pg_catalog.jsonb_build_array((day_entry.value ->> 'indice')::integer))
            else true
          end
        )
      into v_all_plan_days_done;

      v_plan_days := case when v_all_plan_days_done then '[]'::jsonb else v_completed_plan_days end;
      v_plan := pg_catalog.jsonb_set(v_plan, '{dias_completados_rodada}', v_plan_days, true);
      if v_all_plan_days_done then
        v_week := case when coalesce(v_plan ->> 'semana_atual', '') ~ '^\d+$'
          then (v_plan ->> 'semana_atual')::integer else 1 end;
        v_week := (v_week % 4) + 1;
        v_plan := pg_catalog.jsonb_set(v_plan, '{semana_atual}', pg_catalog.to_jsonb(v_week), true);
        v_round_completed := true;
      end if;

      update public.profiles
      set plano_treino = v_plan, updated_at = pg_catalog.now()
      where id = p_user_id;
    end if;
  elsif v_history.treino_tipo is not null and v_history.treino_tipo <> 'custom' then
    v_raw_cycles := case
      when pg_catalog.jsonb_typeof(v_preferences -> 'ciclo_treinos') = 'array'
        then v_preferences -> 'ciclo_treinos'
      else '[]'::jsonb
    end;

    select coalesce(pg_catalog.array_agg(allowed.cycle order by allowed.ordinality), array[]::text[])
    into v_cycles
    from pg_catalog.unnest(array['A', 'B', 'C', 'D', 'E', 'F', 'G']::text[])
      with ordinality as allowed(cycle, ordinality)
    where v_raw_cycles ? allowed.cycle;

    if pg_catalog.cardinality(v_cycles) < 2 then
      v_cycles := array['A', 'B', 'C']::text[];
    end if;

    if v_history.treino_tipo = any(v_cycles) then
      v_completed_cycles := case
        when pg_catalog.jsonb_typeof(v_preferences -> 'ciclos_completados_rodada') = 'object'
          then v_preferences -> 'ciclos_completados_rodada'
        else '{}'::jsonb
      end;
      v_completed_cycles := pg_catalog.jsonb_set(
        v_completed_cycles,
        array[v_history.treino_tipo],
        'true'::jsonb,
        true
      );

      select coalesce(
        pg_catalog.bool_and(coalesce(v_completed_cycles ->> cycle_name = 'true', false)),
        false
      )
      into v_all_cycles_done
      from pg_catalog.unnest(v_cycles) as configured(cycle_name);

      if v_all_cycles_done then
        v_completed_cycles := '{}'::jsonb;
        v_round_completed := true;
      end if;

      v_preferences := pg_catalog.jsonb_set(
        v_preferences,
        '{ciclos_completados_rodada}',
        v_completed_cycles,
        true
      );
      update public.profiles
      set preferencias = v_preferences, updated_at = pg_catalog.now()
      where id = p_user_id;
    end if;
  end if;

  update public.workout_history
  set progression_applied_at = pg_catalog.now(),
      progression_round_completed = v_round_completed
  where id = p_workout_history_id and usuario_id = p_user_id;

  return pg_catalog.jsonb_build_object('applied', true, 'round_completed', v_round_completed);
end;
$_$;

--
-- Name: award_quick_note_atomic(uuid, text, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.award_quick_note_atomic(p_user_id uuid, p_item_id text, p_day_key date) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_profile public.profiles%rowtype;
  v_xp_day jsonb;
  v_rewarded jsonb;
  v_grant jsonb;
  v_xp integer := 0;
  v_meta integer := 0;
  v_xp_today integer := 0;
  v_points_today integer := 0;
begin
  if nullif(trim(p_item_id), '') is null then raise exception using errcode = '22023', message = 'invalid_note_id'; end if;
  if p_day_key <> (now() at time zone 'America/Sao_Paulo')::date then
    raise exception using errcode = 'P0001', message = 'invalid_note_day';
  end if;
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  v_xp_day := coalesce(v_profile.xp_diario, '{}'::jsonb);
  if coalesce(v_xp_day->>'data_reset', '') = p_day_key::text then
    v_xp_today := greatest(0, coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0));
    v_points_today := greatest(0, least(100, coalesce((v_xp_day->>'activity_pontos_hoje')::integer, 0)));
    v_rewarded := case when jsonb_typeof(v_xp_day->'note_rewarded_ids') = 'array' then v_xp_day->'note_rewarded_ids' else '[]'::jsonb end;
  else
    v_rewarded := '[]'::jsonb;
    v_xp_today := 0;
    v_points_today := 0;
  end if;

  if v_rewarded ? trim(p_item_id) then
    return jsonb_build_object(
      'duplicate', true, 'first_of_day', false, 'xp_ganho', 0,
      'meta_points_gained', 0, 'activity_points_today', v_points_today,
      'activity_points_target', 100, 'activity_xp_today', v_xp_today,
      'activity_xp_cap', 500
    );
  end if;

  v_xp := least(5, greatest(0, 500 - v_xp_today));
  v_meta := least(5, greatest(0, 100 - v_points_today));
  v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_xp, v_xp, 0, 0, 0, 0, null);
  v_xp_day := v_grant #> '{profile,xp_diario}';
  v_xp_day := jsonb_set(v_xp_day, '{activity_pontos_hoje}', to_jsonb(v_points_today + v_meta), true);
  v_xp_day := jsonb_set(v_xp_day, '{note_rewarded_ids}', v_rewarded || jsonb_build_array(trim(p_item_id)), true);
  update public.profiles set xp_diario = v_xp_day, updated_at = now() where id = p_user_id;

  return jsonb_build_object(
    'duplicate', false, 'first_of_day', true, 'xp_ganho', v_xp,
    'meta_points_gained', v_meta, 'activity_points_today', v_points_today + v_meta,
    'activity_points_target', 100,
    'activity_xp_today', greatest(0, coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0)),
    'activity_xp_cap', 500
  );
end;
$$;

--
-- Name: claim_admin_test_level_rewards(uuid, integer[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_admin_test_level_rewards(p_user_id uuid, p_levels integer[]) RETURNS integer[]
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_state public.admin_test_state%rowtype;
  v_level integer;
  v_new integer[] := '{}';
  v_current integer;
begin
  if not exists (select 1 from public.profiles where id = p_user_id and role = 'admin') then
    raise exception using errcode = '42501', message = 'admin_only';
  end if;
  select * into v_state from public.admin_test_state where user_id = p_user_id for update;
  if not found or not v_state.evolution_preview_enabled then
    raise exception using errcode = 'P0001', message = 'preview_not_active';
  end if;
  v_current := public.evolyn_xp_level_from_total((select greatest(0, coalesce((gamificacao->>'nivel_xp')::bigint, 0)) from public.profiles where id = p_user_id));
  foreach v_level in array p_levels loop
    if v_level between 1 and v_current and not (v_level = any(v_state.evolution_claimed_levels)) then
      v_new := array_append(v_new, v_level);
    end if;
  end loop;
  update public.admin_test_state
  set evolution_claimed_levels = evolution_claimed_levels || v_new, updated_at = now()
  where user_id = p_user_id;
  return v_new;
end;
$$;

--
-- Name: claim_daily_gift_atomic(uuid, date, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_daily_gift_atomic(p_user_id uuid, p_day_key date, p_reward jsonb) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO ''
    AS $$
  select public.evolyn_claim_daily_gift_atomic_impl(p_user_id, p_day_key, p_reward, '{}'::jsonb, false);
$$;

--
-- Name: claim_daily_gift_atomic(uuid, date, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_daily_gift_atomic(p_user_id uuid, p_day_key date, p_reward jsonb, p_reward_non_xp jsonb) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO ''
    AS $$
  select public.evolyn_claim_daily_gift_atomic_impl(p_user_id, p_day_key, p_reward, p_reward_non_xp, true);
$$;

--
-- Name: claim_daily_goal_atomic(uuid, date, text, jsonb, integer, integer, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_daily_goal_atomic(p_user_id uuid, p_day_key date, p_goal text, p_reward jsonb, p_xp integer, p_leaves integer, p_golden integer, p_frozen integer, p_cosmetic_id text) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inserted integer;
  v_existing jsonb;
begin
  if p_day_key > v_today or p_day_key < v_today - 1 then
    raise exception using errcode = 'P0001', message = 'invalid_goal_day';
  end if;
  insert into public.daily_goal_claims (user_id, day_key, goal, reward)
  values (p_user_id, p_day_key, p_goal, coalesce(p_reward, '{}'::jsonb))
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    select reward into v_existing from public.daily_goal_claims
    where user_id = p_user_id and day_key = p_day_key and goal = p_goal;
    return jsonb_build_object('status', 'already_claimed', 'reward', v_existing);
  end if;
  return jsonb_build_object('status', 'claimed', 'reward', p_reward,
    'wallet', public.evolyn_wallet_grant(p_user_id, greatest(0, p_xp), greatest(0, p_leaves),
      greatest(0, p_golden), greatest(0, p_frozen), p_cosmetic_id));
end;
$$;

--
-- Name: claim_daily_harvest_atomic(uuid, date, integer, integer, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_daily_harvest_atomic(p_user_id uuid, p_day_key date, p_leaves integer, p_golden integer, p_jackpot boolean) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inserted integer;
begin
  if p_day_key > v_today or p_day_key < v_today - 2 then
    raise exception using errcode = 'P0001', message = 'invalid_harvest_day';
  end if;
  if p_leaves < 99 or p_leaves > 500 or p_golden < 0 or p_golden > 10 then
    raise exception using errcode = 'P0001', message = 'invalid_harvest_amount';
  end if;
  insert into public.daily_harvest_claims (user_id, day_key, leaves, golden, jackpot)
  values (p_user_id, p_day_key, p_leaves, p_golden, coalesce(p_jackpot, false))
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return jsonb_build_object('status', 'already_claimed');
  end if;
  return jsonb_build_object('status', 'claimed',
    'wallet', public.evolyn_wallet_grant(p_user_id, 0, p_leaves, p_golden, 0, null));
end;
$$;

--
-- Name: claim_daily_harvest_v2(uuid, integer, integer, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_daily_harvest_v2(p_user_id uuid, p_leaves integer, p_golden integer, p_jackpot boolean) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inserted integer;
begin
  if p_leaves is null or p_golden is null
    or p_leaves < 0 or p_golden < 0
    or (p_leaves > 0) = (p_golden > 0)
    or p_leaves > 200 or p_golden > 20 then
    raise exception using errcode = 'P0001', message = 'invalid_harvest_amount';
  end if;
  insert into public.daily_harvest_claims (user_id, day_key, leaves, golden, jackpot)
  values (p_user_id, v_today, p_leaves, p_golden, coalesce(p_jackpot, false))
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return jsonb_build_object('status', 'already_claimed');
  end if;
  return jsonb_build_object('status', 'claimed',
    'wallet', public.evolyn_wallet_grant(p_user_id, 0, p_leaves, p_golden, 0, null));
end;
$$;

--
-- Name: claim_level_rewards(uuid, integer, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_level_rewards(p_user_id uuid, p_track_version integer, p_rewards jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_gam jsonb;
  v_cos jsonb;
  v_inv jsonb;
  v_pref jsonb;
  v_gems integer;
  v_lifetime_xp bigint;
  v_entry jsonb;
  v_item jsonb;
  v_level integer;
  v_xp_floor bigint;
  v_amount integer;
  v_type text;
  v_cosmetic_id text;
  v_fallback integer;
  v_inserted_count integer;
  v_inventory_items jsonb;
  v_frozen_current integer;
  v_frozen_added integer;
  v_frozen_discarded integer;
  v_claimed_levels jsonb := '[]'::jsonb;
  v_existing_levels jsonb := '[]'::jsonb;
  v_claimed_rewards jsonb := '[]'::jsonb;
  v_existing_rewards jsonb := '[]'::jsonb;
  v_total_leaves integer := 0;
  v_total_golden integer := 0;
  v_total_frozen integer := 0;
  v_total_fallback_leaves integer := 0;
  v_total_cosmetics jsonb := '[]'::jsonb;
  v_reward_leaves integer;
  v_reward_golden integer;
  v_reward_frozen integer;
  v_reward_fallback integer;
  v_reward_cosmetics jsonb;
  v_effective_reward jsonb;
  v_gift_rolls jsonb;
  v_gift_pair jsonb;
  v_gift_pick jsonb;
  v_gift_reward jsonb;
  v_drop jsonb;
  v_reward_xp integer;
  v_total_xp integer := 0;
  v_items_work jsonb;
  v_bonus jsonb;
  v_all_bonus jsonb;
  v_bonus_count integer;
  v_bonus_index integer;
  v_bonus_rewards jsonb:='[]'::jsonb;
begin
  if p_track_version is distinct from 1 then
    raise exception using errcode = 'P0001', message = 'unsupported_level_reward_track';
  end if;

  if jsonb_typeof(p_rewards) <> 'array' or jsonb_array_length(p_rewards) = 0 then
    raise exception using errcode = 'P0001', message = 'invalid_level_rewards_payload';
  end if;

  select
    coalesce(gamificacao, '{}'::jsonb),
    coalesce(cosmeticos, '{}'::jsonb),
    coalesce(inventario, '{"itens":[]}'::jsonb),
    coalesce(preferencias, '{}'::jsonb),
    greatest(0, coalesce(gems, 0))
  into v_gam, v_cos, v_inv, v_pref, v_gems
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'level_reward_profile_missing';
  end if;

  v_lifetime_xp := greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0));

  for v_entry in
    select value
    from jsonb_array_elements(p_rewards)
    order by (value->>'level')::integer
  loop
    v_level := coalesce((v_entry->>'level')::integer, 0);
    v_xp_floor := coalesce((v_entry->>'xpFloor')::bigint, -1);

    if v_level < 1 or v_level > 250 or v_xp_floor < 0 then
      raise exception using errcode = 'P0001', message = 'invalid_level_reward';
    end if;
    if v_lifetime_xp < v_xp_floor then
      raise exception using errcode = 'P0001', message = 'level_reward_locked';
    end if;
    if jsonb_typeof(v_entry->'items') <> 'array' or jsonb_array_length(v_entry->'items') = 0 then
      raise exception using errcode = 'P0001', message = 'invalid_level_reward_items';
    end if;

    insert into public.level_reward_claims (
      user_id,
      level,
      track_version,
      reward_snapshot
    ) values (
      p_user_id,
      v_level,
      p_track_version,
      v_entry
    )
    on conflict (user_id, level, track_version) do nothing;

    get diagnostics v_inserted_count = row_count;

    if v_inserted_count = 0 then
      v_existing_levels := v_existing_levels || jsonb_build_array(v_level);
      select v_existing_rewards || jsonb_build_array(reward_snapshot)
      into v_existing_rewards
      from public.level_reward_claims
      where user_id = p_user_id
        and level = v_level
        and track_version = p_track_version;
      continue;
    end if;

    v_reward_leaves := 0;
    v_reward_xp := 0;
    v_gift_rolls := '[]'::jsonb;
    v_items_work := coalesce(v_entry->'items', '[]'::jsonb);

    -- Mega Plant drops are RNG: each non-XP drop resets pity (pool has no XP today).
    if jsonb_typeof(v_entry->'megaPlant'->'drops') = 'array' then
      for v_drop in select value from jsonb_array_elements(v_entry->'megaPlant'->'drops')
      loop
        update public.profiles
        set gift_xp_pity_streak = 0, updated_at = now()
        where id = p_user_id;
      end loop;
    end if;

    -- Normal gift rolls share global pity; resolve under the same profile lock.
    if jsonb_typeof(v_entry->'giftCandidates') = 'array' then
      for v_gift_pair in select value from jsonb_array_elements(v_entry->'giftCandidates')
      loop
        v_gift_pick := public.evolyn_pick_gift_reward_with_pity(
          p_user_id,
          v_gift_pair->'candidate',
          v_gift_pair->'nonXp'
        );
        v_gift_reward := v_gift_pick->'reward';
        v_gift_rolls := v_gift_rolls || jsonb_build_array(v_gift_reward);

        if coalesce(v_gift_reward->>'type','') = 'xp' or coalesce((v_gift_reward->>'xp')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'xp',
            'amount', coalesce((v_gift_reward->>'xp')::integer, 0)
          ));
        elsif coalesce(v_gift_reward->>'type','') = 'leaves' or coalesce((v_gift_reward->>'leaves')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'leaves',
            'amount', coalesce((v_gift_reward->>'leaves')::integer, 0)
          ));
        elsif coalesce(v_gift_reward->>'type','') = 'golden' or coalesce((v_gift_reward->>'golden')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'golden_leaves',
            'amount', coalesce((v_gift_reward->>'golden')::integer, 0)
          ));
        elsif coalesce(v_gift_reward->>'type','') = 'frozen' or coalesce((v_gift_reward->>'frozen')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'frozen_streak',
            'amount', coalesce((v_gift_reward->>'frozen')::integer, 0),
            'fallbackLeaves', 25
          ));
        elsif nullif(trim(v_gift_reward->>'cosmetic_id'), '') is not null then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'cosmetic',
            'cosmeticId', v_gift_reward->>'cosmetic_id',
            'fallbackLeaves', 1000
          ));
        end if;
      end loop;
    end if;

    v_reward_golden := 0;
    v_reward_frozen := 0;
    v_reward_fallback := 0;
    v_reward_cosmetics := '[]'::jsonb;

    for v_item in select value from jsonb_array_elements(v_items_work)
    loop
      v_type := coalesce(v_item->>'type', '');
      v_amount := greatest(0, coalesce((v_item->>'amount')::integer, 0));

      if v_type = 'leaves' then
        v_reward_leaves := v_reward_leaves + v_amount;
      elsif v_type = 'golden_leaves' then
        v_reward_golden := v_reward_golden + v_amount;
      elsif v_type = 'frozen_streak' then
        v_fallback := greatest(0, coalesce((v_item->>'fallbackLeaves')::integer, 0));
        select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
        into v_frozen_current
        from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
        where item->>'item_id' in ('frozen_streak', 'energy_drink');

        v_frozen_added := least(v_amount, greatest(0, 99 - v_frozen_current));
        v_frozen_discarded := v_amount - v_frozen_added;

        select coalesce(jsonb_agg(item), '[]'::jsonb)
        into v_inventory_items
        from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
        where item->>'item_id' not in ('frozen_streak', 'energy_drink');

        if v_frozen_current + v_frozen_added > 0 then
          v_inventory_items := v_inventory_items || jsonb_build_array(
            jsonb_build_object(
              'item_id', 'frozen_streak',
              'quantidade', v_frozen_current + v_frozen_added
            )
          );
        end if;
        v_inv := jsonb_set(v_inv, '{itens}', v_inventory_items, true);
        v_reward_frozen := v_reward_frozen + v_frozen_added;

        if v_frozen_discarded > 0 then
          v_reward_fallback := v_reward_fallback +
            floor((v_fallback::numeric * v_frozen_discarded) / greatest(1, v_amount))::integer;
        end if;
      elsif v_type = 'xp' then
        v_gam := jsonb_set(
          v_gam,
          '{nivel_xp}',
          to_jsonb(greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0) + v_amount)),
          true
        );
        v_reward_xp := v_reward_xp + v_amount;
      elsif v_type = 'cosmetic' then
        v_cosmetic_id := nullif(trim(v_item->>'cosmeticId'), '');
        v_fallback := greatest(0, coalesce((v_item->>'fallbackLeaves')::integer, 0));
        if v_cosmetic_id is null then
          raise exception using errcode = 'P0001', message = 'invalid_level_reward_cosmetic';
        end if;

        if exists (
          select 1
          from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id)
          where owned.id = v_cosmetic_id
        ) then
          v_reward_fallback := v_reward_fallback + v_fallback;
        else
          v_cos := jsonb_set(
            v_cos,
            '{desbloqueados}',
            coalesce(v_cos->'desbloqueados', '[]'::jsonb) || jsonb_build_array(v_cosmetic_id),
            true
          );
          v_cos := jsonb_set(
            v_cos,
            '{desbloqueios_pendentes}',
            coalesce(v_cos->'desbloqueios_pendentes', '[]'::jsonb) || jsonb_build_array(v_cosmetic_id),
            true
          );
          v_pref := jsonb_set(
            v_pref,
            '{unseen_cosmetic_ids}',
            coalesce(v_pref->'unseen_cosmetic_ids', '[]'::jsonb) || jsonb_build_array(v_cosmetic_id),
            true
          );
          v_reward_cosmetics := v_reward_cosmetics || jsonb_build_array(v_cosmetic_id);
        end if;
      else
        raise exception using errcode = 'P0001', message = 'unsupported_level_reward_type';
      end if;
    end loop;

    v_reward_leaves := v_reward_leaves + v_reward_fallback;
    v_total_leaves := v_total_leaves + v_reward_leaves;
    v_total_golden := v_total_golden + v_reward_golden;
    v_total_frozen := v_total_frozen + v_reward_frozen;
    v_total_fallback_leaves := v_total_fallback_leaves + v_reward_fallback;
    v_total_xp := v_total_xp + v_reward_xp;
    v_total_cosmetics := v_total_cosmetics || v_reward_cosmetics;

    v_effective_reward := (v_entry - 'giftCandidates') || jsonb_build_object(
      'giftRolls', v_gift_rolls,
      'grant', jsonb_build_object(
        'leaves', v_reward_leaves,
        'goldenLeaves', v_reward_golden,
        'frozenStreak', v_reward_frozen,
        'fallbackLeaves', v_reward_fallback,
        'cosmeticIds', v_reward_cosmetics,
        'xp', v_reward_xp
      )
    );

    update public.level_reward_claims
    set reward_snapshot = v_effective_reward
    where user_id = p_user_id
      and level = v_level
      and track_version = p_track_version;

    v_claimed_levels := v_claimed_levels || jsonb_build_array(v_level);
    v_claimed_rewards := v_claimed_rewards || jsonb_build_array(v_effective_reward);
  end loop;

  if jsonb_array_length(v_claimed_levels) > 0 then
    if v_total_leaves > 0 then
      v_cos := jsonb_set(
        v_cos,
        '{moedas}',
        to_jsonb(greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + v_total_leaves),
        true
      );
      v_cos := jsonb_set(
        v_cos,
        '{moedas_total_ganhas}',
        to_jsonb(greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::integer, 0)) + v_total_leaves),
        true
      );
    end if;

    update public.profiles
    set
      gamificacao = v_gam,
      cosmeticos = v_cos,
      inventario = v_inv,
      preferencias = v_pref,
      gems = v_gems + v_total_golden,
      updated_at = now()
    where id = p_user_id;
  end if;

  -- Apply collection grants after the final profile snapshot write.
  -- This avoids overwriting new cosmetic ownership or compensation balances.
  for v_effective_reward in select value from jsonb_array_elements(v_claimed_rewards) loop
    v_all_bonus:='[]'::jsonb;
    v_bonus_count:=case when jsonb_typeof(v_effective_reward->'megaPlant'->'drops')='array' then 1
      else jsonb_array_length(coalesce(v_effective_reward->'giftRolls','[]'::jsonb)) end;
    for v_bonus_index in 1..v_bonus_count loop
      v_bonus:=public.garden_grant_bonus(p_user_id,public.garden_roll_bonus(p_user_id,
        case when jsonb_typeof(v_effective_reward->'megaPlant'->'drops')='array' then 'mega' else 'level' end));
      v_all_bonus:=v_all_bonus||v_bonus;
      select v_total_leaves + coalesce(sum((b->>'amount')::integer),0) into v_total_leaves
        from jsonb_array_elements(v_bonus) b where b->>'type'='leaves';
    end loop;
    v_effective_reward:=v_effective_reward||jsonb_build_object('bonus_rewards',v_all_bonus);
    update public.level_reward_claims set reward_snapshot=v_effective_reward
      where user_id=p_user_id and level=(v_effective_reward->>'level')::integer and track_version=p_track_version;
    v_bonus_rewards:=v_bonus_rewards||jsonb_build_array(v_effective_reward);
  end loop;
  v_claimed_rewards:=v_bonus_rewards;
  return jsonb_build_object(
    'status', case
      when jsonb_array_length(v_claimed_levels) > 0 then 'awarded'
      else 'already_claimed'
    end,
    'claimed_levels', v_claimed_levels,
    'already_claimed_levels', v_existing_levels,
    'rewards', v_claimed_rewards || v_existing_rewards,
    'summary', jsonb_build_object(
      'leaves', v_total_leaves,
      'goldenLeaves', v_total_golden,
      'frozenStreak', v_total_frozen,
      'fallbackLeaves', v_total_fallback_leaves,
      'cosmeticIds', v_total_cosmetics,
      'xp', v_total_xp
    )
  );
end;
$$;

--
-- Name: claim_mission_gift_atomic(uuid, text, text, jsonb, integer, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_mission_gift_atomic(p_user_id uuid, p_quest_id text, p_tier text, p_rewards jsonb, p_leaves integer, p_cosmetic_ids text[]) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inserted integer;
  v_stored jsonb;
  v_id text;
  v_max integer := case p_tier when 'comum' then 1 when 'epico' then 3 when 'lendario' then 4 else 0 end;
begin
  if v_max = 0
    or nullif(trim(coalesce(p_quest_id, '')), '') is null
    or p_rewards is null or jsonb_typeof(p_rewards) <> 'array'
    or jsonb_array_length(p_rewards) < 1 or jsonb_array_length(p_rewards) > v_max
    or p_leaves is null or p_leaves < 0 or p_leaves > 50000
    or coalesce(cardinality(p_cosmetic_ids), 0) > v_max then
    raise exception using errcode = 'P0001', message = 'invalid_mission_gift';
  end if;

  insert into public.mission_gift_claims (user_id, day_key, quest_id, tier, rewards)
  values (p_user_id, v_today, p_quest_id, p_tier, p_rewards)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    select rewards into v_stored from public.mission_gift_claims
    where user_id = p_user_id and day_key = v_today and quest_id = p_quest_id;
    return jsonb_build_object('status', 'already_claimed', 'rewards', v_stored);
  end if;

  if p_leaves > 0 then
    perform public.evolyn_wallet_grant(p_user_id, 0, p_leaves, 0, 0, null);
  end if;
  foreach v_id in array coalesce(p_cosmetic_ids, '{}'::text[]) loop
    perform public.evolyn_wallet_grant(p_user_id, 0, 0, 0, 0, v_id);
  end loop;
  return jsonb_build_object('status', 'claimed', 'rewards', p_rewards);
end;
$$;

--
-- Name: claim_myplant_gift_atomic(uuid, date, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_myplant_gift_atomic(p_user_id uuid, p_day_key date, p_gift_id uuid, p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_gift public.plant_gifts%rowtype;
  v_leaves integer;
  v_golden integer;
  v_grant jsonb;
  v_receipt jsonb;
  v_bonus jsonb;
  v_rewards jsonb;
  v_slot smallint;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_gift from public.plant_gifts
  where id = p_gift_id and user_id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'myplant_gift_not_found';
  end if;
  if v_gift.status = 'claimed' then
    return v_gift.claim_receipt || jsonb_build_object('status', 'already_claimed');
  end if;

  v_leaves := coalesce((v_gift.reward_payload->>'leaves')::integer, 0);
  v_golden := coalesce((v_gift.reward_payload->>'golden_leaves')::integer, 0);
  if v_leaves < 0 or v_leaves > 100000 or v_golden < 0 or v_golden > 1000
     or (v_leaves = 0 and v_golden = 0 and jsonb_array_length(coalesce(v_gift.reward_payload->'bonus_rewards','[]'::jsonb))=0) then
    raise exception using errcode = 'P0001', message = 'invalid_myplant_gift_reward';
  end if;

  v_grant := public.evolyn_apply_economy_delta(
    p_user_id, p_day_key, 0, 0, 0, v_leaves, v_golden, 0, null
  );
  v_bonus:=public.garden_grant_bonus(p_user_id,coalesce(v_gift.reward_payload->'bonus_rewards','[]'::jsonb));
  v_rewards:=case when v_leaves>0 then jsonb_build_array(jsonb_build_object('type','leaves','amount',v_leaves)) else '[]'::jsonb end
    ||case when v_golden>0 then jsonb_build_array(jsonb_build_object('type','golden_leaves','amount',v_golden)) else '[]'::jsonb end||v_bonus;
  select v_leaves + coalesce(sum((b->>'amount')::integer),0) into v_leaves
    from jsonb_array_elements(v_bonus) b where b->>'type'='leaves';
  v_receipt := jsonb_build_object('rewards',v_rewards,
    'status', 'claimed',
    'gift', jsonb_build_object(
      'id', v_gift.id,
      'kind', v_gift.gift_kind,
      'source', v_gift.source_kind,
      'reward_day', v_gift.growth_reward_day,
      'created_at', v_gift.created_at
    ),
    'reward', jsonb_build_object('leaves', v_leaves, 'golden_leaves', v_golden),
    'grant', v_grant
  );
  update public.plant_gifts set
    status = 'claimed',
    claim_idempotency_key = p_idempotency_key,
    claim_receipt = v_receipt,
    claimed_at = pg_catalog.now()
  where id = v_gift.id;

  delete from public.plant_collection_reservations where gift_id=v_gift.id;
  select slot into v_slot from generate_series(0,5) slot where not exists(
    select 1 from public.plant_gifts where user_plant_id=v_gift.user_plant_id and status='pending' and ground_slot=slot) order by slot limit 1;
  if v_slot is not null then
    update public.plant_gifts set ground_slot=v_slot where id=(select id from public.plant_gifts
      where user_plant_id=v_gift.user_plant_id and status='pending' and ground_slot is null order by created_at,id limit 1);
  end if;
  if v_gift.growth_reward_day is not null then
    update public.plant_growth_reward_claims set
      reward_snapshot = v_receipt,
      claimed_at = pg_catalog.now()
    where user_plant_id = v_gift.user_plant_id and reward_day = v_gift.growth_reward_day;
    if not found then
      raise exception using errcode = 'P0001', message = 'myplant_growth_entitlement_missing';
    end if;
  end if;

  return v_receipt;
end;
$$;

--
-- Name: claim_myplant_growth_gift_atomic(uuid, date, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_myplant_growth_gift_atomic(p_user_id uuid, p_day_key date, p_reward_day integer, p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO ''
    AS $$ select public.claim_myplant_growth_v2_atomic(p_user_id,p_day_key,p_reward_day,p_idempotency_key,null); $$;

--
-- Name: claim_myplant_growth_reward_atomic(uuid, date, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_myplant_growth_reward_atomic(p_user_id uuid, p_day_key date, p_reward_day integer, p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO ''
    AS $$ select public.claim_myplant_growth_v2_atomic(p_user_id,p_day_key,p_reward_day,p_idempotency_key,null); $$;

--
-- Name: claim_myplant_growth_v2_atomic(uuid, date, integer, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_myplant_growth_v2_atomic(p_user_id uuid, p_day_key date, p_reward_day integer, p_idempotency_key uuid, p_plant_id uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare v_plant public.user_plants%rowtype; v_claim public.plant_growth_reward_claims%rowtype; v_reward public.plant_species_reward_tracks%rowtype;
  v_gift public.plant_gifts%rowtype; v_result jsonb; v_grant jsonb; v_id uuid;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,7319));
  select * into v_claim from public.plant_growth_reward_claims where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_claim.reward_day<>p_reward_day or (p_plant_id is not null and v_claim.user_plant_id<>p_plant_id) then raise exception 'idempotency_payload_changed'; end if;
    if v_claim.reward_snapshot->>'status'='gift_pending' then
      select * into v_gift from public.plant_gifts where user_plant_id=v_claim.user_plant_id and growth_reward_day=p_reward_day;
      return v_gift.create_receipt||jsonb_build_object('status','already_created');
    end if;
    return v_claim.reward_snapshot||jsonb_build_object('status','already_claimed');
  end if;
  v_id:=case when p_plant_id is null then public.myplant_assert_active(p_user_id,null,null) else p_plant_id end;
  select * into v_plant from public.user_plants where id=v_id and user_id=p_user_id for update;
  if not found then raise exception 'plant_not_owned'; end if;
  select * into v_claim from public.plant_growth_reward_claims where user_plant_id=v_id and reward_day=p_reward_day;
  if found then
    if v_claim.reward_snapshot->>'status'='gift_pending' then
      select * into v_gift from public.plant_gifts where user_plant_id=v_id and growth_reward_day=p_reward_day;
      return v_gift.create_receipt||jsonb_build_object('status','already_created');
    end if;
    return v_claim.reward_snapshot||jsonb_build_object('status','already_claimed');
  end if;
  if p_reward_day>v_plant.growth_day then raise exception 'myplant_reward_locked'; end if;
  select * into v_reward from public.plant_species_reward_tracks where species_id=v_plant.species_id and track_version=v_plant.reward_track_version and reward_day=p_reward_day;
  if not found then raise exception 'myplant_reward_missing'; end if;
  if p_reward_day in (10,20,30) then
    insert into public.plant_gifts(user_id,user_plant_id,source_kind,gift_kind,source_key,growth_reward_day,reward_payload,create_idempotency_key)
      values(p_user_id,v_id,'growth',case when p_reward_day=30 then 'mega' else 'evolution' end,p_reward_day::text,p_reward_day,
        jsonb_build_object('leaves',v_reward.leaves,'golden_leaves',v_reward.golden_leaves),p_idempotency_key) returning * into v_gift;
    v_result:=jsonb_build_object('status','created','gift',jsonb_build_object('id',v_gift.id,'kind',v_gift.gift_kind,'source','growth','reward_day',p_reward_day,
      'created_at',v_gift.created_at,'ground_slot',v_gift.ground_slot,'ground_layout_version',1));
    update public.plant_gifts set create_receipt=v_result where id=v_gift.id;
  else
    v_grant:=public.evolyn_apply_economy_delta(p_user_id,p_day_key,0,0,0,v_reward.leaves,v_reward.golden_leaves,0,null);
    v_result:=jsonb_build_object('status','claimed','reward',jsonb_build_object('leaves',v_reward.leaves,'golden_leaves',v_reward.golden_leaves),'grant',v_grant);
  end if;
  insert into public.plant_growth_reward_claims(user_id,user_plant_id,reward_day,idempotency_key,reward_snapshot)
    values(p_user_id,v_id,p_reward_day,p_idempotency_key,case when v_gift.id is not null then
      jsonb_build_object('status','gift_pending','gift_id',v_gift.id,'reward',jsonb_build_object('day',p_reward_day,'leaves',v_reward.leaves,'golden_leaves',v_reward.golden_leaves)) else v_result end);
  return v_result;
end $$;

--
-- Name: claim_myplant_passive_atomic(uuid, date, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_myplant_passive_atomic(p_user_id uuid, p_day_key date, p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO ''
    AS $$ select public.claim_myplant_passive_v2_atomic(p_user_id,p_day_key,p_idempotency_key,null,null); $$;

--
-- Name: claim_myplant_passive_v2_atomic(uuid, date, uuid, uuid, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_myplant_passive_v2_atomic(p_user_id uuid, p_day_key date, p_idempotency_key uuid, p_plant_id uuid, p_revision bigint) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_existing public.plant_passive_claim_executions%rowtype;
  v_plant public.user_plants%rowtype;
  v_wallet public.plant_passive_wallet%rowtype;
  v_common integer := 0;
  v_golden integer := 0;
  v_grant jsonb := '{}'::jsonb;
  v_result jsonb;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_existing from public.plant_passive_claim_executions
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then if p_plant_id is not null and v_existing.user_plant_id<>p_plant_id then raise exception 'idempotency_payload_changed'; end if; return v_existing.result_snapshot || jsonb_build_object('status', 'already_claimed'); end if;

  perform public.myplant_assert_active(p_user_id,p_plant_id,p_revision);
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

--
-- Name: claim_nutrition_meal_reward_atomic(uuid, date, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_nutrition_meal_reward_atomic(p_user_id uuid, p_day_key date, p_slots_snapshot jsonb DEFAULT '[]'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_existing public.nutrition_daily_meal_claims%rowtype;
  v_grant jsonb;
  v_leaves integer := 100;
begin
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  select * into v_existing
  from public.nutrition_daily_meal_claims
  where user_id = p_user_id and day_key = p_day_key
  for update;

  if found then
    return jsonb_build_object(
      'status', 'already_claimed',
      'leaves', v_existing.leaves_awarded,
      'claimed_at', v_existing.claimed_at,
      'slots_snapshot', v_existing.slots_snapshot
    );
  end if;

  insert into public.nutrition_daily_meal_claims (
    user_id, day_key, claimed_at, leaves_awarded, slots_snapshot
  ) values (
    p_user_id, p_day_key, now(), v_leaves, coalesce(p_slots_snapshot, '[]'::jsonb)
  )
  on conflict (user_id, day_key) do nothing
  returning * into v_existing;

  if not found then
    select * into v_existing
    from public.nutrition_daily_meal_claims
    where user_id = p_user_id and day_key = p_day_key;
    return jsonb_build_object(
      'status', 'already_claimed',
      'leaves', v_existing.leaves_awarded,
      'claimed_at', v_existing.claimed_at,
      'slots_snapshot', v_existing.slots_snapshot
    );
  end if;

  v_grant := public.evolyn_apply_economy_delta(
    p_user_id, p_day_key, 0, 0, 0, v_leaves, 0, 0, null
  );

  return jsonb_build_object(
    'status', 'awarded',
    'leaves', v_leaves,
    'claimed_at', v_existing.claimed_at,
    'slots_snapshot', v_existing.slots_snapshot,
    'grant', v_grant
  );
end;
$$;

--
-- Name: claim_nutrition_meal_reward_atomic(uuid, date, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_nutrition_meal_reward_atomic(p_user_id uuid, p_day_key date, p_reward jsonb, p_slots_snapshot jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_existing public.nutrition_daily_meal_claims%rowtype;
  v_type text;
  v_amount integer;
  v_leaves integer := 0;
  v_grant jsonb;
begin
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  select * into v_existing
  from public.nutrition_daily_meal_claims
  where user_id = p_user_id and day_key = p_day_key
  for update;

  if found then
    return jsonb_build_object(
      'status', 'already_claimed',
      'reward', coalesce(v_existing.reward_payload, jsonb_build_object('type', 'leaves', 'leaves', v_existing.leaves_awarded)),
      'leaves', v_existing.leaves_awarded,
      'claimed_at', v_existing.claimed_at,
      'slots_snapshot', v_existing.slots_snapshot
    );
  end if;

  -- Validate + derive leaves before insert (no economy side-effects yet).
  v_type := p_reward->>'type';
  if v_type = 'xp' then
    v_amount := coalesce((p_reward->>'xp')::integer, 0);
    if v_amount not in (25, 35, 50) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type = 'leaves' then
    v_amount := coalesce((p_reward->>'leaves')::integer, 0);
    if not (
      v_amount between 10 and 30
      or (coalesce((p_reward->>'fallback')::boolean, false) and v_amount = 1000)
    ) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
    v_leaves := v_amount;
  elsif v_type = 'golden' then
    v_amount := coalesce((p_reward->>'golden')::integer, 0);
    if not (
      v_amount between 1 and 3
      or (coalesce((p_reward->>'fallback')::boolean, false) and v_amount = 100)
    ) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type = 'frozen' then
    if coalesce((p_reward->>'frozen')::integer, 0) <> 1 then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type in ('legendary_border', 'mythic_title', 'secret') then
    if nullif(trim(p_reward->>'cosmetic_id'), '') is null then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  else
    raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
  end if;

  -- Reserve the unique claim first. On conflict, return stored payload and
  -- do not grant (loser of the race). Winner continues and grants below;
  -- any failure rolls back insert + grant in the same transaction.
  insert into public.nutrition_daily_meal_claims (
    user_id,
    day_key,
    claimed_at,
    leaves_awarded,
    slots_snapshot,
    reward_payload
  ) values (
    p_user_id,
    p_day_key,
    now(),
    v_leaves,
    coalesce(p_slots_snapshot, '[]'::jsonb),
    p_reward
  )
  on conflict (user_id, day_key) do nothing
  returning * into v_existing;

  if not found then
    select * into v_existing
    from public.nutrition_daily_meal_claims
    where user_id = p_user_id and day_key = p_day_key;
    return jsonb_build_object(
      'status', 'already_claimed',
      'reward', coalesce(v_existing.reward_payload, jsonb_build_object('type', 'leaves', 'leaves', v_existing.leaves_awarded)),
      'leaves', v_existing.leaves_awarded,
      'claimed_at', v_existing.claimed_at,
      'slots_snapshot', v_existing.slots_snapshot
    );
  end if;

  if v_type = 'xp' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_amount, 0, 0, 0, 0, 0, null);
  elsif v_type = 'leaves' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_amount, 0, 0, null);
  elsif v_type = 'golden' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, v_amount, 0, null);
  elsif v_type = 'frozen' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 1, null);
  else
    v_grant := public.evolyn_apply_economy_delta(
      p_user_id, p_day_key, 0, 0, 0, 0, 0, 0, p_reward->>'cosmetic_id'
    );
  end if;

  return jsonb_build_object(
    'status', 'awarded',
    'reward', p_reward,
    'leaves', v_leaves,
    'claimed_at', v_existing.claimed_at,
    'slots_snapshot', v_existing.slots_snapshot,
    'grant', v_grant
  );
end;
$$;

--
-- Name: claim_nutrition_meal_reward_atomic(uuid, date, jsonb, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_nutrition_meal_reward_atomic(p_user_id uuid, p_day_key date, p_reward jsonb, p_slots_snapshot jsonb, p_reward_non_xp jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_existing public.nutrition_daily_meal_claims%rowtype;
  v_type text;
  v_amount integer;
  v_leaves integer := 0;
  v_grant jsonb;
  v_pick jsonb;
  v_reward jsonb;
begin
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  select * into v_existing
  from public.nutrition_daily_meal_claims
  where user_id = p_user_id and day_key = p_day_key
  for update;

  if found then
    return jsonb_build_object(
      'status', 'already_claimed',
      'reward', coalesce(v_existing.reward_payload, jsonb_build_object('type', 'leaves', 'leaves', v_existing.leaves_awarded)),
      'leaves', v_existing.leaves_awarded,
      'claimed_at', v_existing.claimed_at,
      'slots_snapshot', v_existing.slots_snapshot
    );
  end if;

  -- Validate candidate shapes lightly before reserving; final reward chosen after insert.
  if p_reward is null or jsonb_typeof(p_reward) <> 'object' then
    raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
  end if;
  if p_reward_non_xp is null or jsonb_typeof(p_reward_non_xp) <> 'object' then
    raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
  end if;

  -- Reserve unique claim first so concurrent losers never touch pity.
  insert into public.nutrition_daily_meal_claims (
    user_id,
    day_key,
    claimed_at,
    leaves_awarded,
    slots_snapshot,
    reward_payload
  ) values (
    p_user_id,
    p_day_key,
    now(),
    0,
    coalesce(p_slots_snapshot, '[]'::jsonb),
    '{}'::jsonb
  )
  on conflict (user_id, day_key) do nothing
  returning * into v_existing;

  if not found then
    select * into v_existing
    from public.nutrition_daily_meal_claims
    where user_id = p_user_id and day_key = p_day_key;
    return jsonb_build_object(
      'status', 'already_claimed',
      'reward', coalesce(v_existing.reward_payload, jsonb_build_object('type', 'leaves', 'leaves', v_existing.leaves_awarded)),
      'leaves', v_existing.leaves_awarded,
      'claimed_at', v_existing.claimed_at,
      'slots_snapshot', v_existing.slots_snapshot
    );
  end if;

  v_pick := public.evolyn_pick_gift_reward_with_pity(p_user_id, p_reward, p_reward_non_xp);
  v_reward := v_pick->'reward';

  v_type := v_reward->>'type';
  if v_type = 'xp' then
    v_amount := coalesce((v_reward->>'xp')::integer, 0);
    if v_amount not in (25, 35, 50) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type = 'leaves' then
    v_amount := coalesce((v_reward->>'leaves')::integer, 0);
    if not (
      v_amount between 10 and 30
      or (coalesce((v_reward->>'fallback')::boolean, false) and v_amount = 1000)
    ) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
    v_leaves := v_amount;
  elsif v_type = 'golden' then
    v_amount := coalesce((v_reward->>'golden')::integer, 0);
    if not (
      v_amount between 1 and 3
      or (coalesce((v_reward->>'fallback')::boolean, false) and v_amount = 100)
    ) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type = 'frozen' then
    if coalesce((v_reward->>'frozen')::integer, 0) <> 1 then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type in ('legendary_border', 'mythic_title', 'secret') then
    if nullif(trim(v_reward->>'cosmetic_id'), '') is null then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  else
    raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
  end if;

  v_reward:=v_reward||jsonb_build_object('bonus_rewards',public.garden_grant_bonus(p_user_id,public.garden_roll_bonus(p_user_id,'nutrition')));
  update public.nutrition_daily_meal_claims
  set leaves_awarded = v_leaves, reward_payload = v_reward
  where user_id = p_user_id and day_key = p_day_key
  returning * into v_existing;

  if v_type = 'xp' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_amount, 0, 0, 0, 0, 0, null);
  elsif v_type = 'leaves' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_amount, 0, 0, null);
  elsif v_type = 'golden' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, v_amount, 0, null);
  elsif v_type = 'frozen' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 1, null);
  else
    v_grant := public.evolyn_apply_economy_delta(
      p_user_id, p_day_key, 0, 0, 0, 0, 0, 0, v_reward->>'cosmetic_id'
    );
  end if;

  return jsonb_build_object(
    'status', 'awarded',
    'reward', v_reward,
    'leaves', v_leaves,
    'claimed_at', v_existing.claimed_at,
    'slots_snapshot', v_existing.slots_snapshot,
    'grant', v_grant,
    'pity', v_pick
  );
end;
$$;

--
-- Name: claim_quest_reward(uuid, text, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_quest_reward(p_user_id uuid, p_quest_id text, p_period_key text, p_xp integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  rec public.quest_claims%rowtype;
  v_xp integer := greatest(0, coalesce(p_xp, 0));
  v_prev_xp integer;
  v_next_xp integer;
  v_prev_blocks integer;
  v_next_blocks integer;
  v_moedas_gained integer := 0;
  v_gam jsonb;
  v_cos jsonb;
begin
  insert into public.quest_claims (user_id, quest_id, period_key, xp_awarded)
  values (p_user_id, p_quest_id, p_period_key, v_xp)
  on conflict (user_id, quest_id, period_key) do nothing;

  select * into rec
  from public.quest_claims
  where user_id = p_user_id
    and quest_id = p_quest_id
    and period_key = p_period_key
  for update;

  if not found then
    raise exception 'claim slot missing';
  end if;

  if rec.rewarded_at is not null then
    return jsonb_build_object(
      'status', 'already_rewarded',
      'xp_awarded', coalesce(rec.xp_awarded, 0),
      'moedas_ganhas', 0
    );
  end if;

  update public.quest_claims
  set
    rewarded_at = now(),
    xp_awarded = v_xp
  where user_id = p_user_id
    and quest_id = p_quest_id
    and period_key = p_period_key
    and rewarded_at is null;

  if not found then
    return jsonb_build_object(
      'status', 'already_rewarded',
      'xp_awarded', coalesce(rec.xp_awarded, 0),
      'moedas_ganhas', 0
    );
  end if;

  if v_xp > 0 then
    select coalesce(gamificacao, '{}'::jsonb), coalesce(cosmeticos, '{}'::jsonb)
      into v_gam, v_cos
    from public.profiles
    where id = p_user_id
    for update;

    if not found then
      raise exception 'profile missing';
    end if;

    v_prev_xp := greatest(0, coalesce((v_gam->>'nivel_xp')::int, 0));
    v_next_xp := v_prev_xp + v_xp;
    v_prev_blocks := greatest(0, coalesce((v_cos->>'moedas_xp_blocos')::int, 0));
    v_next_blocks := floor(v_next_xp / 10.0)::int;
    v_moedas_gained := greatest(0, v_next_blocks - v_prev_blocks);

    v_gam := jsonb_set(v_gam, '{nivel_xp}', to_jsonb(v_next_xp), true);

    if v_moedas_gained > 0 then
      v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(
        greatest(0, coalesce((v_cos->>'moedas')::int, 0)) + v_moedas_gained
      ), true);
      v_cos := jsonb_set(v_cos, '{moedas_total_ganhas}', to_jsonb(
        greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::int, 0)) + v_moedas_gained
      ), true);
      v_cos := jsonb_set(v_cos, '{moedas_xp_blocos}', to_jsonb(v_next_blocks), true);
    end if;

    update public.profiles
    set
      gamificacao = v_gam,
      cosmeticos = v_cos
    where id = p_user_id;
  end if;

  return jsonb_build_object(
    'status', 'awarded',
    'xp_awarded', v_xp,
    'moedas_ganhas', v_moedas_gained
  );
end;
$$;

--
-- Name: claim_quest_reward_v2(uuid, text, text, integer, integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_quest_reward_v2(p_user_id uuid, p_quest_id text, p_period_key text, p_xp integer, p_leaves integer, p_golden integer) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  rec public.quest_claims%rowtype;
begin
  insert into public.quest_claims (user_id, quest_id, period_key, xp_awarded)
  values (p_user_id, p_quest_id, p_period_key, greatest(0, p_xp))
  on conflict (user_id, quest_id, period_key) do nothing;
  select * into rec from public.quest_claims
  where user_id = p_user_id and quest_id = p_quest_id and period_key = p_period_key for update;
  if rec.rewarded_at is not null then
    return jsonb_build_object('status', 'already_rewarded');
  end if;
  update public.quest_claims set rewarded_at = now(), xp_awarded = greatest(0, p_xp)
  where user_id = p_user_id and quest_id = p_quest_id and period_key = p_period_key;
  return jsonb_build_object('status', 'awarded',
    'wallet', public.evolyn_wallet_grant(p_user_id, greatest(0, p_xp), greatest(0, p_leaves), greatest(0, p_golden), 0, null));
end;
$$;

--
-- Name: claim_quest_slot(uuid, text, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_quest_slot(p_user_id uuid, p_quest_id text, p_period_key text, p_xp integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  rec public.quest_claims%rowtype;
begin
  insert into public.quest_claims (user_id, quest_id, period_key, xp_awarded)
  values (p_user_id, p_quest_id, p_period_key, p_xp)
  on conflict (user_id, quest_id, period_key) do nothing;

  select * into rec
  from public.quest_claims
  where user_id = p_user_id
    and quest_id = p_quest_id
    and period_key = p_period_key
  for update;

  if not found then
    raise exception 'claim slot missing';
  end if;

  return jsonb_build_object(
    'already_rewarded', rec.rewarded_at is not null,
    'xp_awarded', rec.xp_awarded
  );
end;
$$;

--
-- Name: complete_activity_atomic(uuid, uuid, uuid, text, date, timestamp with time zone, text, uuid, jsonb, text, integer, numeric, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.complete_activity_atomic(p_user_id uuid, p_activity_id uuid, p_client_completion_id uuid, p_kind text, p_day_key date, p_completed_at timestamp with time zone, p_occurrence_key text, p_routine_id uuid, p_metrics jsonb, p_note text, p_duration_min integer, p_value numeric, p_source text) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_activity public.activities%rowtype;
  v_existing public.activity_logs%rowtype;
  v_log public.activity_logs%rowtype;
  v_xp_day jsonb;
  v_used_xp integer := 0;
  v_points_today integer := 0;
  v_distinct_count integer := 0;
  v_first_activity boolean := false;
  v_base integer := 0;
  v_bonus integer := 0;
  v_awarded integer := 0;
  v_meta_points_gained integer := 0;
  v_metrics jsonb := coalesce(p_metrics, '{}'::jsonb);
  v_grant jsonb;
begin
  if p_kind not in ('full', 'minimum') or p_source not in ('quick', 'routine') then
    raise exception using errcode = 'P0001', message = 'invalid_activity_completion';
  end if;
  if p_day_key <> (now() at time zone 'America/Sao_Paulo')::date then
    raise exception using errcode = 'P0001', message = 'invalid_activity_day';
  end if;
  select * into v_activity from public.activities
  where id = p_activity_id and user_id = p_user_id and archived_at is null;
  if not found then raise exception using errcode = 'P0002', message = 'activity_not_found'; end if;
  select coalesce(xp_diario, '{}'::jsonb) into v_xp_day from public.profiles
  where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;

  select * into v_existing from public.activity_logs
  where user_id = p_user_id and client_completion_id = p_client_completion_id;
  if found then
    if coalesce(v_xp_day->>'data_reset', '') = p_day_key::text then
      v_used_xp := greatest(0, coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0));
      v_points_today := greatest(0, least(100, coalesce((v_xp_day->>'activity_pontos_hoje')::integer, 0)));
    end if;
    return jsonb_build_object(
      'status', 'duplicate', 'log', to_jsonb(v_existing), 'xp', 0,
      'meta_points_gained', 0, 'activity_points_today', v_points_today,
      'activity_points_target', 100, 'activity_xp_today', v_used_xp,
      'activity_xp_cap', 500, 'duplicate', true, 'first_of_day', false,
      'routine_bonus_xp', 0
    );
  end if;

  if coalesce(v_xp_day->>'data_reset', '') = p_day_key::text then
    v_used_xp := greatest(0, coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0));
    v_points_today := greatest(0, least(100, coalesce((v_xp_day->>'activity_pontos_hoje')::integer, 0)));
  end if;

  select count(distinct activity_id)::integer into v_distinct_count
  from public.activity_logs where user_id = p_user_id and day_key = p_day_key;
  v_first_activity := not exists (
    select 1 from public.activity_logs
    where user_id = p_user_id and activity_id = p_activity_id and day_key = p_day_key
  );
  if v_first_activity then
    if v_distinct_count < 5 then v_base := case when p_kind = 'minimum' then 25 else 50 end;
    else v_base := 5;
    end if;
    v_meta_points_gained := least(20, greatest(0, 100 - v_points_today));
  end if;

  if p_routine_id is not null then
    if not exists (
      select 1 from public.routines r join public.routine_items ri on ri.routine_id = r.id
      where r.id = p_routine_id and r.user_id = p_user_id and r.archived_at is null and ri.activity_id = p_activity_id
    ) then raise exception using errcode = 'P0002', message = 'routine_not_found'; end if;
    if exists (
      select 1 from public.routine_items ri
      left join public.activities a on a.id = ri.activity_id and a.user_id = p_user_id and a.archived_at is null
      where ri.routine_id = p_routine_id and a.id is null
    ) then raise exception using errcode = 'P0002', message = 'routine_not_runnable'; end if;
    if not exists (
      select 1 from public.routine_items ri
      join public.activities a on a.id = ri.activity_id and a.user_id = p_user_id and a.archived_at is null
      where ri.routine_id = p_routine_id and ri.activity_id <> p_activity_id
        and not exists (
          select 1 from public.activity_logs l where l.user_id = p_user_id and l.routine_id = p_routine_id
            and l.activity_id = ri.activity_id and l.day_key = p_day_key
        )
    ) and not exists (
      select 1 from public.activity_logs l where l.user_id = p_user_id and l.routine_id = p_routine_id
        and l.day_key = p_day_key and coalesce((l.metrics->>'routine_bonus_xp')::integer, 0) > 0
    ) then
      v_bonus := 10;
    end if;
  end if;

  v_awarded := least(v_base + v_bonus, greatest(0, 500 - v_used_xp));
  v_bonus := least(v_bonus, greatest(0, v_awarded - v_base));
  if v_bonus > 0 then v_metrics := jsonb_set(v_metrics, '{routine_bonus_xp}', to_jsonb(v_bonus), true);
  else v_metrics := v_metrics - 'routine_bonus_xp';
  end if;

  insert into public.activity_logs (
    user_id, activity_id, activity_name_snapshot, routine_id, day_key, completed_at,
    kind, occurrence_key, client_completion_id, metrics, note, duration_min, value,
    xp_awarded, leaves_awarded, source
  ) values (
    p_user_id, p_activity_id, v_activity.name, p_routine_id, p_day_key, p_completed_at,
    p_kind, p_occurrence_key, p_client_completion_id, v_metrics, p_note, p_duration_min,
    p_value, v_awarded, 0, p_source
  ) returning * into v_log;

  v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_awarded, v_awarded, 0, 0, 0, 0, null);
  v_xp_day := jsonb_set(v_grant #> '{profile,xp_diario}', '{activity_pontos_hoje}', to_jsonb(v_points_today + v_meta_points_gained), true);
  update public.profiles set xp_diario = v_xp_day, updated_at = now() where id = p_user_id;
  v_grant := jsonb_set(v_grant, '{profile,xp_diario}', v_xp_day, true);

  return jsonb_build_object(
    'status', 'awarded', 'log', to_jsonb(v_log), 'xp', v_awarded,
    'routine_bonus_xp', v_bonus, 'meta_points_gained', v_meta_points_gained,
    'activity_points_today', v_points_today + v_meta_points_gained,
    'activity_points_target', 100,
    'activity_xp_today', greatest(0, coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0)),
    'activity_xp_cap', 500, 'duplicate', false, 'first_of_day', v_first_activity,
    'grant', v_grant
  );
end;
$$;

--
-- Name: complete_routine_block_atomic(uuid, uuid, uuid, date, text, timestamp with time zone, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.complete_routine_block_atomic(p_user_id uuid, p_block_id uuid, p_op_id uuid, p_day_key date, p_status text, p_completed_at timestamp with time zone, p_on_time boolean) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  c_block_xp constant integer := 15;
  c_on_time_xp constant integer := 5;
  c_full_blocks constant integer := 10;
  c_extra_xp constant integer := 3;
  c_daily_cap constant integer := 280;
  c_perfect_xp constant integer := 30;
  c_perfect_min constant integer := 3;
  c_max_days_back constant integer := 7;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_block public.routine_blocks%rowtype;
  v_log public.routine_block_logs%rowtype;
  v_gam jsonb;
  v_xp_day jsonb;
  v_old_xp bigint;
  v_delta integer := 0;
  v_tasks integer := 0;
  v_done integer := 0;
  v_on_time integer := 0;
  v_already integer := 0;
  v_day_complete boolean := false;
begin
  if p_status not in ('done', 'skipped', 'undone') then
    raise exception using errcode = 'P0001', message = 'invalid_routine_status';
  end if;
  if p_day_key > v_today or p_day_key < v_today - c_max_days_back then
    raise exception using errcode = 'P0001', message = 'invalid_routine_day';
  end if;

  select * into v_block from public.routine_blocks where id = p_block_id and user_id = p_user_id;
  if not found then raise exception using errcode = 'P0002', message = 'routine_block_not_found'; end if;

  select coalesce(gamificacao, '{}'::jsonb), coalesce(xp_diario, '{}'::jsonb)
  into v_gam, v_xp_day
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;

  select * into v_log from public.routine_block_logs
  where user_id = p_user_id and block_id = p_block_id and day_key = p_day_key;

  if found and v_log.last_op_id = p_op_id then
    return jsonb_build_object('status', 'duplicate', 'duplicate', true, 'log', to_jsonb(v_log),
      'xp', 0, 'perfect_day_bonus', 0, 'day_complete', false);
  end if;

  if not found then
    insert into public.routine_block_logs (user_id, block_id, day_key, status, completed_at, on_time, xp_awarded, last_op_id)
    values (p_user_id, p_block_id, p_day_key, p_status, p_completed_at, coalesce(p_on_time, false), 0, p_op_id)
    returning * into v_log;
  else
    update public.routine_block_logs
    set status = p_status, completed_at = p_completed_at, on_time = coalesce(p_on_time, false), last_op_id = p_op_id
    where id = v_log.id
    returning * into v_log;
  end if;

  -- Dia completo: todas as tarefas do dia concluídas. O XP do dia é pago uma única vez.
  if p_status = 'done' and v_block.kind = 'task'
    and not exists (select 1 from public.routine_day_bonuses where user_id = p_user_id and day_key = p_day_key) then
    select count(*)::integer into v_tasks from public.routine_blocks b
    where b.user_id = p_user_id and b.kind = 'task'
      and (b.archived_at is null or b.archived_at::date > p_day_key)
      and (b.once_date = p_day_key or (b.once_date is null and extract(dow from p_day_key)::smallint = any (b.weekdays)));
    select count(*)::integer, count(*) filter (where l.on_time)::integer
    into v_done, v_on_time
    from public.routine_block_logs l
    join public.routine_blocks b on b.id = l.block_id
    where l.user_id = p_user_id and l.day_key = p_day_key and l.status = 'done' and b.kind = 'task'
      and (b.archived_at is null or b.archived_at::date > p_day_key);

    if v_tasks > 0 and v_done >= v_tasks then
      v_day_complete := true;
      v_delta := least(c_daily_cap,
        least(v_tasks, c_full_blocks) * c_block_xp
        + greatest(0, v_tasks - c_full_blocks) * c_extra_xp
        + least(v_on_time, c_full_blocks) * c_on_time_xp
        + case when v_tasks >= c_perfect_min then c_perfect_xp else 0 end);
      -- XP por bloco já pago neste dia pela regra antiga não é pago de novo.
      select coalesce(sum(xp_awarded), 0)::integer into v_already from public.routine_block_logs
      where user_id = p_user_id and day_key = p_day_key;
      v_delta := greatest(0, v_delta - v_already);
      insert into public.routine_day_bonuses (user_id, day_key, xp) values (p_user_id, p_day_key, v_delta);
    end if;
  end if;

  if v_delta <> 0 then
    v_old_xp := greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0));
    v_gam := jsonb_set(v_gam, '{nivel_xp}', to_jsonb(greatest(0, v_old_xp + v_delta)), true);
    if p_day_key = v_today and coalesce(v_xp_day->>'data_reset', '') = v_today::text then
      v_xp_day := jsonb_set(v_xp_day, '{ganho_hoje}',
        to_jsonb(greatest(0, coalesce((v_xp_day->>'ganho_hoje')::integer, 0) + v_delta)), true);
    end if;
    update public.profiles set gamificacao = v_gam, xp_diario = v_xp_day, updated_at = now() where id = p_user_id;
  end if;

  return jsonb_build_object(
    'status', 'applied', 'duplicate', false, 'log', to_jsonb(v_log),
    'xp', v_delta, 'perfect_day_bonus', 0, 'day_complete', v_day_complete,
    'xp_before', coalesce((v_gam->>'nivel_xp')::bigint, 0) - v_delta,
    'xp_after', coalesce((v_gam->>'nivel_xp')::bigint, 0)
  );
end;
$$;

--
-- Name: consume_auth_rate_limit(text, text, integer, integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.consume_auth_rate_limit(p_bucket text, p_key_hash text, p_limit integer, p_window_seconds integer, p_block_seconds integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  current_row public.auth_rate_limits%rowtype;
  now_at timestamptz := clock_timestamp();
  next_attempts integer;
  next_blocked_until timestamptz;
begin
  if p_bucket = '' or p_key_hash = '' or p_limit < 1 or p_window_seconds < 1 or p_block_seconds < 1 then
    raise exception 'invalid_rate_limit_arguments';
  end if;

  insert into public.auth_rate_limits (bucket, key_hash)
  values (p_bucket, p_key_hash)
  on conflict (bucket, key_hash) do nothing;

  select * into current_row
  from public.auth_rate_limits
  where bucket = p_bucket and key_hash = p_key_hash
  for update;

  if current_row.blocked_until is not null and current_row.blocked_until > now_at then
    return jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', greatest(1, ceil(extract(epoch from current_row.blocked_until - now_at))::integer)
    );
  end if;

  if current_row.window_started_at + make_interval(secs => p_window_seconds) <= now_at then
    next_attempts := 1;
    next_blocked_until := null;
    update public.auth_rate_limits
    set window_started_at = now_at, attempts = next_attempts, blocked_until = null, updated_at = now_at
    where bucket = p_bucket and key_hash = p_key_hash;
  else
    next_attempts := current_row.attempts + 1;
    next_blocked_until := case
      when next_attempts > p_limit then now_at + make_interval(secs => p_block_seconds)
      else null
    end;
    update public.auth_rate_limits
    set attempts = next_attempts, blocked_until = next_blocked_until, updated_at = now_at
    where bucket = p_bucket and key_hash = p_key_hash;
  end if;

  return jsonb_build_object(
    'allowed', next_attempts <= p_limit,
    'retry_after_seconds', case when next_blocked_until is null then 0 else p_block_seconds end
  );
end;
$$;

--
-- Name: convert_google_calendar_import(uuid, uuid, text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.convert_google_calendar_import(p_user_id uuid, p_import_id uuid, p_target text, p_schedule jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  imported public.google_calendar_imports%rowtype;
  activity_id uuid;
  routine_id uuid;
  reminder_id uuid;
  result_id uuid;
  normalized_schedule jsonb;
  reminder_schedule jsonb;
  reminder jsonb;
  now_iso text := to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if p_target not in ('activity', 'routine', 'reminder') then
    raise exception 'invalid_google_calendar_conversion_target';
  end if;

  normalized_schedule := case
    when jsonb_typeof(p_schedule) = 'object' then p_schedule
    else '{"kind":"unscheduled","weekdays":[],"times":[]}'::jsonb
  end;

  select * into imported
  from public.google_calendar_imports
  where id = p_import_id and user_id = p_user_id
  for update;

  if not found then raise exception 'google_calendar_import_not_found'; end if;
  if imported.status = 'converted' then
    return jsonb_build_object(
      'type', imported.converted_type,
      'id', imported.converted_id,
      'already_converted', true
    );
  end if;
  if imported.status <> 'suggested' then
    raise exception 'google_calendar_import_not_available';
  end if;

  if p_target = 'reminder' then
    reminder_id := gen_random_uuid();
    reminder_schedule := case
      when normalized_schedule->>'kind' = 'once' then
        jsonb_build_object('kind', 'once', 'at', normalized_schedule->>'once_at')
      when normalized_schedule->>'kind' in ('daily', 'weekdays') then
        jsonb_build_object(
          'kind', 'recurring',
          'times', coalesce(normalized_schedule->'times', '["09:00"]'::jsonb),
          'weekdays', case
            when normalized_schedule->>'kind' = 'daily' then '[0,1,2,3,4,5,6]'::jsonb
            else coalesce(normalized_schedule->'weekdays', '[]'::jsonb)
          end
        )
      else jsonb_build_object(
        'kind', 'once',
        'at', coalesce(imported.starts_at, imported.all_day_date::timestamp + time '09:00')
      )
    end;
    reminder := jsonb_build_object(
      'version', 2,
      'id', reminder_id::text,
      'title', left(imported.title, 60),
      'message', left(coalesce(imported.description, 'Importado do Google Agenda.'), 160),
      'icon', 'alarm',
      'color', 'emerald',
      'sound', 'app_default',
      'schedule', reminder_schedule,
      'enabled', true,
      'createdAt', now_iso,
      'updatedAt', now_iso
    );
    update public.profiles
    set preferencias = jsonb_set(
      coalesce(preferencias, '{}'::jsonb),
      '{lembretes_personalizados}',
      coalesce(preferencias->'lembretes_personalizados', '[]'::jsonb) || jsonb_build_array(reminder),
      true
    )
    where id = p_user_id;
    if not found then raise exception 'profile_not_found'; end if;
    result_id := reminder_id;
  else
    insert into public.activities (user_id, name, category, icon, color, schedule)
    values (p_user_id, left(imported.title, 40), 'outro', 'calendar', 'emerald', normalized_schedule)
    returning id into activity_id;
    result_id := activity_id;

    if p_target = 'routine' then
      insert into public.routines (user_id, name, icon, color, schedule)
      values (p_user_id, left(imported.title, 40), 'calendar', 'emerald', normalized_schedule)
      returning id into routine_id;
      insert into public.routine_items (routine_id, activity_id, position)
      values (routine_id, activity_id, 0);
      result_id := routine_id;
    end if;
  end if;

  update public.google_calendar_imports
  set status = 'converted', converted_type = p_target,
      converted_id = result_id, updated_at = now()
  where id = p_import_id and user_id = p_user_id;

  return jsonb_build_object(
    'type', p_target,
    'id', result_id,
    'activity_id', activity_id,
    'already_converted', false
  );
end;
$$;

--
-- Name: create_nutrition_log_batch_atomic(uuid, text, text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_nutrition_log_batch_atomic(p_user_id uuid, p_idempotency_key text, p_request_hash text, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_request public.nutrition_log_batch_idempotency%rowtype;
  v_day_key date;
  v_meal_type text;
  v_logs jsonb;
  v_response jsonb;
begin
  if p_user_id is null
    or p_idempotency_key is null
    or char_length(p_idempotency_key) not between 1 and 80
    or p_request_hash is null
    or char_length(p_request_hash) <> 64
    or jsonb_typeof(p_rows) <> 'array'
    or jsonb_array_length(p_rows) not between 1 and 40 then
    raise exception using errcode = '22023', message = 'invalid_nutrition_batch';
  end if;

  select * into v_request
  from public.nutrition_log_batch_idempotency
  where user_id = p_user_id and idempotency_key = p_idempotency_key
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'nutrition_batch_reservation_not_found';
  end if;
  if v_request.request_hash <> p_request_hash then
    raise exception using errcode = '23505', message = 'nutrition_batch_idempotency_conflict';
  end if;
  if v_request.status = 'completed' then
    return v_request.response;
  end if;
  if v_request.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'nutrition_batch_not_pending';
  end if;

  select (p_rows -> 0 ->> 'day_key')::date, p_rows -> 0 ->> 'meal_type'
    into v_day_key, v_meal_type;
  if v_day_key is null or v_meal_type not in ('breakfast', 'lunch', 'snack', 'dinner', 'supper', 'other')
    or exists (
      select 1
      from jsonb_to_recordset(p_rows) as x(user_id uuid, day_key date, meal_type text)
      where x.user_id is distinct from p_user_id
        or x.day_key is distinct from v_day_key
        or x.meal_type is distinct from v_meal_type
    ) then
    raise exception using errcode = '22023', message = 'invalid_nutrition_batch_rows';
  end if;

  with inserted as (
    insert into public.food_logs (
      user_id, food_id, food_name_snapshot, serving_description_snapshot,
      serving_grams_snapshot, meal_type, quantity, grams, calories,
      protein_g, carbs_g, fat_g, fiber_g, day_key, eaten_at, note
    )
    select
      x.user_id, x.food_id, x.food_name_snapshot, x.serving_description_snapshot,
      x.serving_grams_snapshot, x.meal_type, x.quantity, x.grams, x.calories,
      x.protein_g, x.carbs_g, x.fat_g, x.fiber_g, x.day_key, x.eaten_at, x.note
    from jsonb_to_recordset(p_rows) as x(
      user_id uuid,
      food_id uuid,
      food_name_snapshot text,
      serving_description_snapshot text,
      serving_grams_snapshot numeric,
      meal_type text,
      quantity numeric,
      grams numeric,
      calories numeric,
      protein_g numeric,
      carbs_g numeric,
      fat_g numeric,
      fiber_g numeric,
      day_key date,
      eaten_at timestamptz,
      note text
    )
    returning *
  )
  select coalesce(jsonb_agg(to_jsonb(inserted) order by inserted.eaten_at, inserted.id), '[]'::jsonb)
    into v_logs
  from inserted;

  delete from public.nutrition_daily_meal_states
  where user_id = p_user_id and day_key = v_day_key and meal_type = v_meal_type;

  v_response := jsonb_build_object('logs', v_logs, 'idempotency_key', p_idempotency_key);
  update public.nutrition_log_batch_idempotency
  set status = 'completed', response = v_response, updated_at = now()
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  return v_response;
end;
$$;

--
-- Name: disconnect_google_calendar(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.disconnect_google_calendar(p_user_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  delete from public.google_calendar_oauth_states where user_id = p_user_id;
  delete from public.google_calendar_imports where user_id = p_user_id;
  delete from public.google_calendar_event_links where user_id = p_user_id;
  delete from public.google_calendar_connections where user_id = p_user_id;
end;
$$;

--
-- Name: enforce_saved_workout_slot_capacity(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_saved_workout_slot_capacity() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_workouts jsonb;
  v_saved_count integer;
begin
  v_workouts := coalesce(new.dados_salvos->'treinos_salvos', '[]'::jsonb);
  if pg_catalog.jsonb_typeof(v_workouts) <> 'array' then
    raise exception using errcode = '23514', message = 'invalid_saved_workout_list';
  end if;

  v_saved_count := pg_catalog.jsonb_array_length(v_workouts);
  if v_saved_count > new.saved_workout_slots then
    raise exception using errcode = '23514', message = 'saved_workout_slot_capacity_exceeded';
  end if;

  return new;
end;
$$;

--
-- Name: ensure_myplant_initialized_atomic(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ensure_myplant_initialized_atomic(p_user_id uuid) RETURNS uuid
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare v_species uuid; v_pot uuid; v_plant uuid;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,7319));
  -- Existing level-5 entitlement: append only this key under the profile lock.
  update public.profiles set cosmeticos=jsonb_set(
    jsonb_set(coalesce(cosmeticos,'{}'::jsonb),'{desbloqueados}',coalesce(cosmeticos->'desbloqueados','[]'::jsonb)||jsonb_build_array('myplant_leaves_autumn'),true),
    '{desbloqueios_pendentes}',coalesce(cosmeticos->'desbloqueios_pendentes','[]'::jsonb)||jsonb_build_array('myplant_leaves_autumn'),true)
    where id=p_user_id and coalesce((gamificacao->>'nivel_xp')::integer,0)>=700
      and not(coalesce(cosmeticos->'desbloqueados','[]'::jsonb) ? 'myplant_leaves_autumn');
  select id into v_species from public.plant_species where slug='sprout_01';
  select id into v_pot from public.plant_pots where slug='default';
  if v_species is null or v_pot is null then raise exception 'myplant_catalog_missing'; end if;
  insert into public.user_plant_settings(user_id) values(p_user_id) on conflict do nothing;
  insert into public.plant_collection_state(user_id) values(p_user_id) on conflict do nothing;
  insert into public.user_plants(user_id,species_id) values(p_user_id,v_species) on conflict(user_id,species_id) do nothing;
  select id into v_plant from public.user_plants where user_id=p_user_id and equipped;
  if v_plant is null then
    update public.user_plants set equipped=true,active_since=now() where user_id=p_user_id and species_id=v_species returning id into v_plant;
  end if;
  if not exists(select 1 from public.user_plant_pots where user_id=p_user_id and equipped) then
    insert into public.user_plant_pots(user_id,pot_id,equipped) values(p_user_id,v_pot,true)
    on conflict(user_id,pot_id) do update set equipped=true;
  end if;
  insert into public.plant_passive_wallet(user_plant_id) values(v_plant) on conflict do nothing;
  return v_plant;
end $$;

--
-- Name: evolyn_apply_economy_delta(uuid, date, integer, integer, integer, integer, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.evolyn_apply_economy_delta(p_user_id uuid, p_day_key date, p_xp integer DEFAULT 0, p_activity_xp integer DEFAULT 0, p_workout_xp integer DEFAULT 0, p_leaves integer DEFAULT 0, p_golden integer DEFAULT 0, p_frozen integer DEFAULT 0, p_cosmetic_id text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_gam jsonb;
  v_xp_day jsonb;
  v_cos jsonb;
  v_inv jsonb;
  v_pref jsonb;
  v_gems integer;
  v_old_xp bigint;
  v_new_xp bigint;
  v_old_blocks integer;
  v_new_blocks integer;
  v_derived_leaves integer;
  v_total_leaves integer;
  v_week_key text;
  v_week jsonb;
  v_items jsonb;
  v_frozen_current integer;
  v_frozen_added integer;
  v_activity_used integer := 0;
  v_activity_xp integer := 0;
  v_xp integer := 0;
begin
  if least(p_xp, p_activity_xp, p_workout_xp, p_leaves, p_golden, p_frozen) < 0 then
    raise exception using errcode = 'P0001', message = 'invalid_economy_delta';
  end if;

  select coalesce(gamificacao, '{}'::jsonb), coalesce(xp_diario, '{}'::jsonb),
    coalesce(cosmeticos, '{}'::jsonb), coalesce(inventario, '{"itens":[]}'::jsonb),
    coalesce(preferencias, '{}'::jsonb), greatest(0, coalesce(gems, 0))
  into v_gam, v_xp_day, v_cos, v_inv, v_pref, v_gems
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;

  if coalesce(v_xp_day->>'data_reset', '') <> p_day_key::text then
    v_xp_day := jsonb_build_object(
      'ganho_hoje', 0,
      'data_reset', p_day_key::text,
      'activity_ganho_hoje', 0,
      'activity_pontos_hoje', 0,
      'workout_awarded_today', false,
      'note_rewarded_ids', '[]'::jsonb
    );
  else
    v_activity_used := greatest(0, coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0));
  end if;

  v_activity_xp := least(greatest(0, p_activity_xp), greatest(0, 500 - v_activity_used));
  v_xp := case when p_activity_xp > 0 then least(p_xp, v_activity_xp) else p_xp end;

  v_old_xp := greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0));
  v_new_xp := v_old_xp + v_xp;
  v_gam := jsonb_set(v_gam, '{nivel_xp}', to_jsonb(v_new_xp), true);
  v_xp_day := jsonb_set(
    v_xp_day, '{ganho_hoje}',
    to_jsonb(greatest(0, coalesce((v_xp_day->>'ganho_hoje')::integer, 0)) + v_xp), true
  );
  if v_activity_xp > 0 then
    v_xp_day := jsonb_set(
      v_xp_day, '{activity_ganho_hoje}', to_jsonb(v_activity_used + v_activity_xp), true
    );
  end if;
  if p_workout_xp > 0 then
    v_xp_day := jsonb_set(v_xp_day, '{workout_awarded_today}', 'true'::jsonb, true);
    v_xp_day := jsonb_set(v_xp_day, '{workout_reward_xp}', to_jsonb(p_workout_xp), true);
  end if;

  v_old_blocks := greatest(0, coalesce((v_cos->>'moedas_xp_blocos')::integer, floor(v_old_xp / 10.0)::integer));
  v_new_blocks := floor(v_new_xp / 10.0)::integer;
  v_derived_leaves := greatest(0, v_new_blocks - v_old_blocks);
  v_total_leaves := p_leaves + v_derived_leaves;
  if v_total_leaves > 0 then
    v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + v_total_leaves), true);
    v_cos := jsonb_set(v_cos, '{moedas_total_ganhas}', to_jsonb(greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::integer, coalesce((v_cos->>'moedas')::integer, 0))) + v_total_leaves), true);
  end if;
  v_cos := jsonb_set(v_cos, '{moedas_xp_blocos}', to_jsonb(greatest(v_old_blocks, v_new_blocks)), true);

  v_week_key := (p_day_key - extract(dow from p_day_key)::integer)::text;
  v_week := v_gam->'week_stats';
  if v_week is null or coalesce(v_week->>'week_key', '') <> v_week_key then
    if v_week is not null then v_gam := jsonb_set(v_gam, '{week_stats_prev}', v_week, true); end if;
    v_week := jsonb_build_object('week_key', v_week_key, 'xp', 0, 'moedas', 0);
  end if;
  v_week := jsonb_set(v_week, '{xp}', to_jsonb(greatest(0, coalesce((v_week->>'xp')::integer, 0)) + v_xp), true);
  v_week := jsonb_set(v_week, '{moedas}', to_jsonb(greatest(0, coalesce((v_week->>'moedas')::integer, 0)) + v_total_leaves), true);
  v_gam := jsonb_set(v_gam, '{week_stats}', v_week, true);

  if p_golden > 0 then v_gems := v_gems + p_golden; end if;
  select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
  into v_frozen_current
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' in ('frozen_streak', 'energy_drink');
  v_frozen_added := least(p_frozen, greatest(0, 99 - v_frozen_current));
  if p_frozen > 0 then
    select coalesce(jsonb_agg(item), '[]'::jsonb) into v_items
    from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
    where item->>'item_id' not in ('frozen_streak', 'energy_drink');
    if v_frozen_current + v_frozen_added > 0 then
      v_items := v_items || jsonb_build_array(jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_frozen_current + v_frozen_added));
    end if;
    v_inv := jsonb_set(v_inv, '{itens}', v_items, true);
  end if;

  if nullif(trim(p_cosmetic_id), '') is not null and not exists (
    select 1 from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id)
    where owned.id = p_cosmetic_id
  ) then
    v_cos := jsonb_set(v_cos, '{desbloqueados}', coalesce(v_cos->'desbloqueados', '[]'::jsonb) || jsonb_build_array(p_cosmetic_id), true);
    v_cos := jsonb_set(v_cos, '{desbloqueios_pendentes}', coalesce(v_cos->'desbloqueios_pendentes', '[]'::jsonb) || jsonb_build_array(p_cosmetic_id), true);
    v_pref := jsonb_set(v_pref, '{unseen_cosmetic_ids}', coalesce(v_pref->'unseen_cosmetic_ids', '[]'::jsonb) || jsonb_build_array(p_cosmetic_id), true);
  end if;

  update public.profiles set gamificacao = v_gam, xp_diario = v_xp_day,
    cosmeticos = v_cos, inventario = v_inv, preferencias = v_pref,
    gems = v_gems, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object(
    'xp', v_xp, 'activity_xp', v_activity_xp, 'leaves', v_total_leaves, 'golden', p_golden,
    'frozen', v_frozen_added, 'profile', jsonb_build_object(
      'gamificacao', v_gam, 'xp_diario', v_xp_day, 'cosmeticos', v_cos,
      'inventario', v_inv, 'preferencias', v_pref, 'gems', v_gems
    )
  );
end;
$$;

--
-- Name: evolyn_apply_launch_conversion(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.evolyn_apply_launch_conversion(p_user_id uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_cos jsonb;
  v_inv jsonb;
  v_frozen integer;
  v_folgas integer;
  v_leftover_leaves integer;
  v_refund integer;
  v_refunded jsonb;
  v_items jsonb;
  v_total integer;
  -- Preços em Folhas dos itens pagos retirados (shared/cosmetics.ts no momento do lançamento).
  v_prices constant jsonb := jsonb_build_object(
    'som_pop', 1, 'som_retro', 3, 'som_pixel', 6, 'som_metal', 6, 'som_epico', 9,
    'som_bolha', 2, 'som_treino', 4, 'som_boss', 7, 'som_noturno', 7, 'som_vitoria', 10,
    'fundo_aurora', 120, 'fundo_vulcao', 200, 'fundo_galaxia', 743, 'fundo_dojo', 140,
    'fundo_floresta', 155, 'fundo_praia', 85, 'fundo_templo', 210, 'fundo_neon', 245,
    'fundo_oceano', 150, 'fundo_ceu', 90, 'fundo_montanhas', 160, 'fundo_nevasca', 220
  );
begin
  if exists (select 1 from public.launch_conversions where user_id = p_user_id) then
    return jsonb_build_object('status', 'already_applied');
  end if;

  select coalesce(cosmeticos, '{}'::jsonb), coalesce(inventario, '{"itens":[]}'::jsonb)
  into v_cos, v_inv
  from public.profiles where id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'profile_missing');
  end if;

  select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
  into v_frozen
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' in ('frozen_streak', 'energy_drink');

  v_folgas := least(2, v_frozen / 7);
  v_leftover_leaves := (v_frozen - v_folgas * 7) * 25;

  select coalesce(jsonb_agg(owned.id), '[]'::jsonb), coalesce(sum((v_prices->>owned.id)::integer), 0)
  into v_refunded, v_refund
  from (
    select distinct value as id
    from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb))
  ) owned
  where v_prices ? owned.id;

  -- Inventário: troca Frozen/energy_drink por uma linha frozen_streak com as Folgas.
  select coalesce(jsonb_agg(item), '[]'::jsonb)
  into v_items
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' not in ('frozen_streak', 'energy_drink');
  if v_folgas > 0 then
    v_items := v_items || jsonb_build_array(jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_folgas));
  end if;

  v_total := v_leftover_leaves + v_refund;
  if v_total > 0 then
    v_cos := jsonb_set(v_cos, '{moedas}',
      to_jsonb(greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + v_total), true);
  end if;

  update public.profiles
  set cosmeticos = v_cos,
      inventario = jsonb_set(v_inv, '{itens}', v_items, true),
      updated_at = now()
  where id = p_user_id;

  insert into public.launch_conversions (user_id, frozen_before, folgas_after, refund_leaves, details)
  values (p_user_id, v_frozen, v_folgas, v_total,
    jsonb_build_object('frozen_leftover_leaves', v_leftover_leaves, 'refund_items', v_refunded, 'refund_items_leaves', v_refund));

  return jsonb_build_object('status', 'applied', 'frozen_before', v_frozen, 'folgas', v_folgas,
    'leaves', v_total, 'refunded_items', v_refunded);
end;
$$;

--
-- Name: evolyn_apply_launch_conversions_all(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.evolyn_apply_launch_conversions_all() RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_id uuid;
  v_applied integer := 0;
  v_skipped integer := 0;
  v_result jsonb;
begin
  for v_id in select id from public.profiles order by id loop
    v_result := public.evolyn_apply_launch_conversion(v_id);
    if v_result->>'status' = 'applied' then v_applied := v_applied + 1; else v_skipped := v_skipped + 1; end if;
  end loop;
  return jsonb_build_object('applied', v_applied, 'skipped', v_skipped);
end;
$$;

--
-- Name: evolyn_claim_daily_gift_atomic_impl(uuid, date, jsonb, jsonb, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.evolyn_claim_daily_gift_atomic_impl(p_user_id uuid, p_day_key date, p_reward jsonb, p_reward_non_xp jsonb, p_use_pity boolean) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_claim public.daily_reward_claims%rowtype;
  v_xp_day jsonb;
  v_type text;
  v_amount integer;
  v_grant jsonb;
  v_pick jsonb;
  v_reward jsonb;
begin
  if p_day_key <> (now() at time zone 'America/Sao_Paulo')::date then
    raise exception using errcode = 'P0001', message = 'invalid_daily_gift_day';
  end if;
  select coalesce(xp_diario, '{}'::jsonb) into v_xp_day
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  if coalesce(v_xp_day->>'data_reset', '') <> p_day_key::text
    or greatest(0, least(100, coalesce((v_xp_day->>'activity_pontos_hoje')::integer, 0))) < 100 then
    raise exception using errcode = 'P0001', message = 'daily_gift_locked';
  end if;

  insert into public.daily_reward_claims (user_id, day_key, unlocked_at)
  values (p_user_id, p_day_key, now()) on conflict (user_id, day_key) do nothing;
  select * into v_claim from public.daily_reward_claims
  where user_id = p_user_id and day_key = p_day_key for update;
  if v_claim.claimed_at is not null and v_claim.reward_payload is not null then
    return jsonb_build_object('status', 'already_claimed', 'reward', v_claim.reward_payload, 'claimed_at', v_claim.claimed_at);
  end if;

  -- Reserve before pity/grant so retries cannot award twice.
  update public.daily_reward_claims set claimed_at = now()
  where user_id = p_user_id and day_key = p_day_key and claimed_at is null
  returning * into v_claim;
  if not found then
    select * into v_claim from public.daily_reward_claims
    where user_id = p_user_id and day_key = p_day_key;
    return jsonb_build_object('status', 'already_claimed', 'reward', v_claim.reward_payload, 'claimed_at', v_claim.claimed_at);
  end if;

  if p_use_pity then
    v_pick := public.evolyn_pick_gift_reward_with_pity(p_user_id, p_reward, p_reward_non_xp);
    v_reward := v_pick->'reward';
  else
    v_reward := p_reward;
    v_pick := null;
  end if;

  v_type := v_reward->>'type';
  if v_type = 'xp' then
    v_amount := coalesce((v_reward->>'xp')::integer, 0);
    if v_amount not in (25, 35, 50) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_amount, 0, 0, 0, 0, 0, null);
  elsif v_type = 'leaves' then
    v_amount := coalesce((v_reward->>'leaves')::integer, 0);
    if not (v_amount between 10 and 30 or (coalesce((v_reward->>'fallback')::boolean, false) and v_amount = 1000)) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_amount, 0, 0, null);
  elsif v_type = 'golden' then
    v_amount := coalesce((v_reward->>'golden')::integer, 0);
    if not (v_amount between 1 and 3 or (coalesce((v_reward->>'fallback')::boolean, false) and v_amount = 100)) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, v_amount, 0, null);
  elsif v_type = 'frozen' then
    if coalesce((v_reward->>'frozen')::integer, 0) <> 1 then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 1, null);
  elsif v_type in ('legendary_border', 'mythic_title', 'secret') then
    if nullif(trim(v_reward->>'cosmetic_id'), '') is null then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 0, v_reward->>'cosmetic_id');
  else
    raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward';
  end if;

  v_reward:=v_reward||jsonb_build_object('bonus_rewards',public.garden_grant_bonus(p_user_id,public.garden_roll_bonus(p_user_id,'daily')));
  update public.daily_reward_claims set reward_type = v_type, reward_payload = v_reward
  where user_id = p_user_id and day_key = p_day_key returning * into v_claim;
  return jsonb_build_object(
    'status', 'awarded', 'reward', v_reward, 'claimed_at', v_claim.claimed_at,
    'grant', v_grant, 'pity', v_pick
  );
end;
$$;

--
-- Name: evolyn_pick_gift_reward_with_pity(uuid, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.evolyn_pick_gift_reward_with_pity(p_user_id uuid, p_candidate jsonb, p_non_xp jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_pity integer := 0;
  v_reward jsonb;
  v_forced boolean := false;
  v_is_xp boolean := false;
begin
  if p_candidate is null or jsonb_typeof(p_candidate) <> 'object' then
    raise exception using errcode = 'P0001', message = 'invalid_gift_reward_candidate';
  end if;
  if p_non_xp is null or jsonb_typeof(p_non_xp) <> 'object' then
    raise exception using errcode = 'P0001', message = 'invalid_gift_reward_non_xp';
  end if;
  if coalesce(p_non_xp->>'type', '') = 'xp' or coalesce((p_non_xp->>'xp')::integer, 0) > 0 then
    raise exception using errcode = 'P0001', message = 'invalid_gift_reward_non_xp';
  end if;

  select greatest(0, least(4, coalesce(gift_xp_pity_streak, 0)))
  into v_pity
  from public.profiles
  where id = p_user_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  if v_pity >= 4 then
    v_reward := p_non_xp;
    v_forced := true;
    v_pity := 0;
  else
    v_reward := p_candidate;
    v_is_xp := coalesce(v_reward->>'type', '') = 'xp'
      or coalesce((v_reward->>'xp')::integer, 0) > 0;
    if v_is_xp then
      v_pity := v_pity + 1;
    else
      v_pity := 0;
    end if;
  end if;

  update public.profiles
  set gift_xp_pity_streak = v_pity, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object(
    'reward', v_reward,
    'pity_after', v_pity,
    'forced_non_xp', v_forced
  );
end;
$$;

--
-- Name: evolyn_wallet_grant(uuid, integer, integer, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.evolyn_wallet_grant(p_user_id uuid, p_xp integer DEFAULT 0, p_leaves integer DEFAULT 0, p_golden integer DEFAULT 0, p_frozen integer DEFAULT 0, p_cosmetic_id text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_gam jsonb;
  v_cos jsonb;
  v_inv jsonb;
  v_gems integer;
  v_xp bigint;
  v_frozen_current integer;
  v_frozen_next integer;
  v_items jsonb;
begin
  if least(p_xp, p_leaves, p_golden, p_frozen) < 0 then
    raise exception using errcode = 'P0001', message = 'invalid_wallet_grant';
  end if;
  select coalesce(gamificacao, '{}'::jsonb), coalesce(cosmeticos, '{}'::jsonb),
    coalesce(inventario, '{"itens":[]}'::jsonb), greatest(0, coalesce(gems, 0))
  into v_gam, v_cos, v_inv, v_gems
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;

  v_xp := greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0)) + p_xp;
  v_gam := jsonb_set(v_gam, '{nivel_xp}', to_jsonb(v_xp), true);
  v_cos := jsonb_set(v_cos, '{moedas_xp_blocos}',
    to_jsonb(greatest(coalesce((v_cos->>'moedas_xp_blocos')::integer, 0), floor(v_xp / 10.0)::integer)), true);
  if p_leaves > 0 then
    v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + p_leaves), true);
    v_cos := jsonb_set(v_cos, '{moedas_total_ganhas}',
      to_jsonb(greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::integer, 0)) + p_leaves), true);
  end if;
  if nullif(trim(coalesce(p_cosmetic_id, '')), '') is not null and not exists (
    select 1 from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id) where owned.id = p_cosmetic_id
  ) then
    v_cos := jsonb_set(v_cos, '{desbloqueados}', coalesce(v_cos->'desbloqueados', '[]'::jsonb) || to_jsonb(p_cosmetic_id), true);
  end if;
  if p_frozen > 0 then
    select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0) into v_frozen_current
    from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
    where item->>'item_id' in ('frozen_streak', 'energy_drink');
    v_frozen_next := least(99, v_frozen_current + p_frozen);
    select coalesce(jsonb_agg(item), '[]'::jsonb) into v_items
    from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
    where item->>'item_id' not in ('frozen_streak', 'energy_drink');
    v_inv := jsonb_set(v_inv, '{itens}', v_items || jsonb_build_array(jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_frozen_next)), true);
  end if;

  update public.profiles
  set gamificacao = v_gam, cosmeticos = v_cos, inventario = v_inv, gems = v_gems + p_golden, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object('nivel_xp', v_xp, 'leaves', (v_cos->>'moedas')::integer, 'golden', v_gems + p_golden);
end;
$$;

--
-- Name: evolyn_xp_level_from_total(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.evolyn_xp_level_from_total(p_total bigint) RETURNS integer
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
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

--
-- Name: FUNCTION evolyn_xp_level_from_total(p_total bigint); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.evolyn_xp_level_from_total(p_total bigint) IS 'Equivalente canônico a shared/types/xp-level xpLevelFromTotal — usado no backfill Level Pass V2.';

--
-- Name: evolyn_xp_required_for_next_level(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.evolyn_xp_required_for_next_level(p_level integer) RETURNS bigint
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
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

--
-- Name: exchange_golden_leaves_atomic(uuid, integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.exchange_golden_leaves_atomic(p_user_id uuid, p_golden integer, p_leaves integer) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_cos jsonb;
  v_gems integer;
  v_leaves integer;
begin
  if p_golden <= 0 or p_leaves <= 0 then
    raise exception using errcode = 'P0001', message = 'invalid_exchange';
  end if;

  select coalesce(cosmeticos, '{}'::jsonb), greatest(0, coalesce(gems, 0))
  into v_cos, v_gems
  from public.profiles where id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'profile_missing');
  end if;
  if v_gems < p_golden then
    return jsonb_build_object('status', 'insufficient', 'golden', v_gems);
  end if;

  v_leaves := greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + p_leaves;
  v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_leaves), true);
  v_cos := jsonb_set(v_cos, '{moedas_total_ganhas}',
    to_jsonb(greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::integer, 0)) + p_leaves), true);

  update public.profiles
  set cosmeticos = v_cos, gems = v_gems - p_golden, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object('status', 'exchanged', 'leaves', v_leaves, 'golden', v_gems - p_golden);
end;
$$;

--
-- Name: execute_admin_activity_meta_test_code(uuid, uuid, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.execute_admin_activity_meta_test_code(p_user_id uuid, p_execution_id uuid, p_today date) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_profile public.profiles%rowtype;
  v_existing jsonb;
  v_xp jsonb;
  v_result jsonb;
  v_xp_today integer := 0;
begin
  if p_today <> (now() at time zone 'America/Sao_Paulo')::date then
    raise exception using errcode = 'P0001', message = 'invalid_admin_test_day';
  end if;
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found or coalesce(v_profile.role, 'user') <> 'admin' then
    raise exception using errcode = '42501', message = 'admin_only';
  end if;
  select result into v_existing from public.admin_test_code_executions
  where user_id = p_user_id and execution_id = p_execution_id;
  if found then return v_existing || jsonb_build_object('replayed', true); end if;

  v_xp := coalesce(v_profile.xp_diario, '{}'::jsonb);
  if coalesce(v_xp->>'data_reset', '') <> p_today::text then
    v_xp := jsonb_build_object(
      'ganho_hoje', 0, 'data_reset', p_today::text, 'activity_ganho_hoje', 0,
      'activity_pontos_hoje', 0, 'workout_awarded_today', false, 'note_rewarded_ids', '[]'::jsonb
    );
  end if;
  v_xp := jsonb_set(v_xp, '{activity_pontos_hoje}', '100'::jsonb, true);
  v_xp_today := greatest(0, coalesce((v_xp->>'activity_ganho_hoje')::integer, 0));
  delete from public.daily_reward_claims where user_id = p_user_id and day_key = p_today;
  insert into public.daily_reward_claims(user_id, day_key, unlocked_at)
  values (p_user_id, p_today, now());
  update public.profiles set xp_diario = v_xp, updated_at = now() where id = p_user_id;

  v_result := jsonb_build_object(
    'code', 'meta', 'execution_id', p_execution_id, 'replayed', false,
    'activity_points_today', 100, 'activity_points_target', 100,
    'activity_xp_today', v_xp_today, 'activity_xp_cap', 500, 'daily_gift_ready', true
  );
  insert into public.admin_test_code_executions(user_id, execution_id, code, result)
  values (p_user_id, p_execution_id, 'meta', v_result);
  return v_result;
end;
$$;

--
-- Name: execute_admin_reset_test_code(uuid, uuid, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.execute_admin_reset_test_code(p_user_id uuid, p_execution_id uuid, p_today date) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_profile public.profiles%rowtype;
  v_existing jsonb;
  v_gam jsonb;
  v_result jsonb;
begin
  if p_today <> (now() at time zone 'America/Sao_Paulo')::date then
    raise exception using errcode = 'P0001', message = 'invalid_admin_test_day';
  end if;
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found or coalesce(v_profile.role, 'user') <> 'admin' then
    raise exception using errcode = '42501', message = 'admin_only';
  end if;
  select result into v_existing from public.admin_test_code_executions
  where user_id = p_user_id and execution_id = p_execution_id;
  if found then return v_existing || jsonb_build_object('replayed', true); end if;

  delete from public.activity_logs where user_id = p_user_id and day_key = p_today;
  delete from public.active_days where user_id = p_user_id and day_key = p_today;
  delete from public.daily_reward_claims where user_id = p_user_id and day_key = p_today;
  delete from public.daily_workout_rewards where user_id = p_user_id and day_key = p_today;
  delete from public.nutrition_daily_meal_claims where user_id = p_user_id and day_key = p_today;
  delete from public.food_logs where user_id = p_user_id and day_key = p_today;
  delete from public.workout_history
    where usuario_id = p_user_id and (concluido_em at time zone 'America/Sao_Paulo')::date = p_today;
  delete from public.quest_claims where user_id = p_user_id and period_key = p_today::text;
  delete from public.quest_assignments where user_id = p_user_id and period_key = p_today::text;
  delete from public.admin_test_state where user_id = p_user_id;

  v_gam := coalesce(v_profile.gamificacao, '{}'::jsonb) - 'streak_freeze_notice' - 'streak_freeze_notice_pending';
  update public.profiles set
    xp_diario = jsonb_build_object(
      'ganho_hoje', 0, 'data_reset', p_today::text, 'activity_ganho_hoje', 0,
      'activity_pontos_hoje', 0, 'workout_awarded_today', false, 'note_rewarded_ids', '[]'::jsonb
    ),
    gamificacao = v_gam,
    updated_at = now()
  where id = p_user_id;

  v_result := jsonb_build_object('code', 'reset', 'execution_id', p_execution_id, 'replayed', false, 'day_reset', p_today::text);
  insert into public.admin_test_code_executions(user_id, execution_id, code, result)
  values (p_user_id, p_execution_id, 'reset', v_result);
  return v_result;
end;
$$;

--
-- Name: execute_admin_test_code(uuid, uuid, text, date, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.execute_admin_test_code(p_user_id uuid, p_execution_id uuid, p_code text, p_today date, p_payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_profile public.profiles%rowtype;
  v_existing jsonb;
  v_result jsonb;
  v_gam jsonb;
  v_cos jsonb;
  v_xp jsonb;
  v_before integer;
  v_after integer;
  v_balance integer;
begin
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found or coalesce(v_profile.role, 'user') <> 'admin' then
    raise exception using errcode = '42501', message = 'admin_only';
  end if;

  select result into v_existing
  from public.admin_test_code_executions
  where user_id = p_user_id and execution_id = p_execution_id;
  if found then
    return v_existing || jsonb_build_object('replayed', true);
  end if;

  if p_code not in ('levelup', 'streak', 'frozen', 'reset', 'evolucao', 'meta', 'missao', 'folhas', 'dourada') then
    raise exception using errcode = '22023', message = 'invalid_admin_test_code';
  end if;

  v_gam := coalesce(v_profile.gamificacao, '{}'::jsonb);
  v_cos := coalesce(v_profile.cosmeticos, '{}'::jsonb);
  v_xp := coalesce(v_profile.xp_diario, '{}'::jsonb);
  v_result := jsonb_build_object('code', p_code, 'execution_id', p_execution_id, 'replayed', false);

  if p_code = 'levelup' then
    v_before := greatest(0, coalesce((v_gam->>'nivel_xp')::integer, 0));
    if p_payload->>'expected_xp' is null or v_before <> (p_payload->>'expected_xp')::integer then
      raise exception using errcode = '40001', message = 'admin_test_state_changed';
    end if;
    v_after := greatest(v_before, coalesce((p_payload->>'target_xp')::integer, v_before));
    v_gam := jsonb_set(v_gam, '{nivel_xp}', to_jsonb(v_after), true);
    update public.profiles set gamificacao = v_gam, updated_at = now() where id = p_user_id;
    v_result := v_result || jsonb_build_object('xp_before', v_before, 'xp_after', v_after);

  elsif p_code = 'streak' then
    v_before := greatest(0, coalesce((v_gam->>'streak_atual')::integer, 0));
    v_after := v_before + 1;
    v_gam := jsonb_set(v_gam, '{streak_atual}', to_jsonb(v_after), true);
    v_gam := jsonb_set(v_gam, '{streak_maior}', to_jsonb(greatest(v_after, coalesce((v_gam->>'streak_maior')::integer, 0))), true);
    update public.profiles set gamificacao = v_gam, updated_at = now() where id = p_user_id;
    v_result := v_result || jsonb_build_object('streak_before', v_before, 'streak_after', v_after);

  elsif p_code = 'frozen' then
    v_result := v_result || jsonb_build_object(
      'preserved_streak', greatest(0, coalesce((v_gam->>'streak_atual')::integer, 0)),
      'frozen_days', jsonb_build_array(p_today::text)
    );

  elsif p_code = 'folhas' then
    v_balance := greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + 100;
    v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_balance), true);
    v_cos := jsonb_set(v_cos, '{moedas_total_ganhas}', to_jsonb(greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::integer, 0)) + 100), true);
    update public.profiles set cosmeticos = v_cos, updated_at = now() where id = p_user_id;
    v_result := v_result || jsonb_build_object('wallet_currency', 'leaves', 'wallet_delta', 100, 'wallet_balance', v_balance);

  elsif p_code = 'dourada' then
    v_balance := greatest(0, coalesce(v_profile.gems, 0)) + 1;
    update public.profiles set gems = v_balance, updated_at = now() where id = p_user_id;
    v_result := v_result || jsonb_build_object('wallet_currency', 'golden_leaves', 'wallet_delta', 1, 'wallet_balance', v_balance);

  elsif p_code = 'meta' then
    v_xp := jsonb_set(v_xp, '{data_reset}', to_jsonb(p_today::text), true);
    v_xp := jsonb_set(v_xp, '{activity_ganho_hoje}', to_jsonb(100), true);
    v_xp := jsonb_set(v_xp, '{ganho_hoje}', to_jsonb(greatest(100, coalesce((v_xp->>'ganho_hoje')::integer, 0))), true);
    delete from public.daily_reward_claims where user_id = p_user_id and day_key = p_today;
    insert into public.daily_reward_claims(user_id, day_key, unlocked_at) values (p_user_id, p_today, now());
    update public.profiles set xp_diario = v_xp, updated_at = now() where id = p_user_id;
    v_result := v_result || jsonb_build_object('activity_xp_today', 100, 'daily_gift_ready', true);

  elsif p_code = 'missao' then
    insert into public.admin_test_state(user_id, mission_preview_id, updated_at)
    values (p_user_id, nullif(p_payload->>'mission_id', ''), now())
    on conflict (user_id) do update set mission_preview_id = excluded.mission_preview_id, updated_at = now();
    v_result := v_result || jsonb_build_object('mission_preview_id', nullif(p_payload->>'mission_id', ''));

  elsif p_code = 'evolucao' then
    insert into public.admin_test_state(user_id, evolution_preview_enabled, evolution_claimed_levels, updated_at)
    values (p_user_id, true, '{}', now())
    on conflict (user_id) do update set evolution_preview_enabled = true, evolution_claimed_levels = '{}', updated_at = now();
    v_result := v_result || jsonb_build_object('evolution_preview', true);

  elsif p_code = 'reset' then
    delete from public.activity_logs where user_id = p_user_id and day_key = p_today;
    delete from public.active_days where user_id = p_user_id and day_key = p_today;
    delete from public.daily_reward_claims where user_id = p_user_id and day_key = p_today;
    delete from public.daily_workout_rewards where user_id = p_user_id and day_key = p_today;
    delete from public.nutrition_daily_meal_claims where user_id = p_user_id and day_key = p_today;
    delete from public.food_logs where user_id = p_user_id and day_key = p_today;
    delete from public.workout_history
      where usuario_id = p_user_id and (concluido_em at time zone 'America/Sao_Paulo')::date = p_today;
    delete from public.quest_claims where user_id = p_user_id and period_key = p_today::text;
    delete from public.quest_assignments where user_id = p_user_id and period_key = p_today::text;
    delete from public.admin_test_state where user_id = p_user_id;
    v_xp := jsonb_build_object(
      'ganho_hoje', 0,
      'data_reset', p_today::text,
      'activity_ganho_hoje', 0,
      'workout_awarded_today', false,
      'note_rewarded_ids', jsonb_build_array()
    );
    v_gam := v_gam - 'streak_freeze_notice' - 'streak_freeze_notice_pending';
    update public.profiles set xp_diario = v_xp, gamificacao = v_gam, updated_at = now() where id = p_user_id;
    v_result := v_result || jsonb_build_object('day_reset', p_today::text);
  end if;

  insert into public.admin_test_code_executions(user_id, execution_id, code, result)
  values (p_user_id, p_execution_id, p_code, v_result);
  return v_result;
end;
$$;

--
-- Name: finalize_daily_workout_reward(uuid, uuid, date, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.finalize_daily_workout_reward(p_user_id uuid, p_history_id uuid, p_day_key date, p_candidate_xp integer) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_history public.workout_history%rowtype;
  v_reward public.daily_workout_rewards%rowtype;
  v_inserted integer;
  v_xp integer := 0;
  v_grant jsonb;
begin
  if p_candidate_xp < 100 or p_candidate_xp > 150 then
    raise exception using errcode = 'P0001', message = 'invalid_workout_xp';
  end if;
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  select * into v_history from public.workout_history
  where id = p_history_id and usuario_id = p_user_id and atividade is null for update;
  if not found then raise exception using errcode = 'P0002', message = 'workout_history_not_found'; end if;
  if v_history.reward_finalized_at is not null then
    return jsonb_build_object('status', 'already_finalized', 'xp', v_history.xp_ganho, 'first_workout_today', v_history.xp_ganho > 0);
  end if;

  insert into public.daily_workout_rewards (user_id, day_key, xp_awarded, workout_history_id)
  values (p_user_id, p_day_key, p_candidate_xp, p_history_id)
  on conflict (user_id, day_key) do nothing;
  get diagnostics v_inserted = row_count;
  select * into v_reward from public.daily_workout_rewards
  where user_id = p_user_id and day_key = p_day_key for update;

  if v_reward.applied_at is null then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_reward.xp_awarded, 0, v_reward.xp_awarded, 0, 0, 0, null);
    update public.daily_workout_rewards set applied_at = now() where user_id = p_user_id and day_key = p_day_key;
    update public.workout_history set xp_ganho = v_reward.xp_awarded, reward_finalized_at = now()
    where id = v_reward.workout_history_id and usuario_id = p_user_id;
  end if;

  if v_reward.workout_history_id = p_history_id then v_xp := v_reward.xp_awarded; end if;
  update public.workout_history set xp_ganho = v_xp, reward_finalized_at = now()
  where id = p_history_id and usuario_id = p_user_id;
  return jsonb_build_object('status', case when v_inserted > 0 then 'awarded' else 'finalized' end,
    'xp', v_xp, 'first_workout_today', v_xp > 0, 'grant', v_grant);
end;
$$;

--
-- Name: garden_assign_gift_slot(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.garden_assign_gift_slot() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  perform 1 from public.profiles where id=new.user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text,7319));
  select slot into new.ground_slot from generate_series(0,5) slot
    where not exists(select 1 from public.plant_gifts where user_plant_id=new.user_plant_id and status='pending' and ground_slot=slot)
    order by random() limit 1;
  return new;
end $$;

--
-- Name: garden_grant_bonus(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.garden_grant_bonus(p_user_id uuid, p_rewards jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare v_item jsonb; v_result jsonb:='[]'::jsonb; v_id uuid; v_kind text; v_amount integer; v_catalog public.plant_collection_catalog%rowtype;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  for v_item in select value from jsonb_array_elements(coalesce(p_rewards,'[]'::jsonb)) loop
    v_kind:=v_item->>'type';
    if v_kind='leaves' then
      v_amount:=(v_item->>'amount')::integer;
      if v_amount<1 or v_amount>100000 then raise exception 'invalid_garden_compensation'; end if;
      perform public.evolyn_apply_economy_delta(p_user_id,(now() at time zone 'America/Sao_Paulo')::date,0,0,0,v_amount,0,0,null);
      v_result:=v_result||jsonb_build_array(v_item);
    elsif v_kind in ('plant_species','plant_cosmetic') then
      select * into v_catalog from public.plant_collection_catalog where item_id=v_item->>'item_id';
      if not found or (v_kind='plant_species')<>(v_catalog.category='species') then raise exception 'invalid_garden_reward'; end if;
      if public.garden_owns_item(p_user_id,v_catalog.item_id) then
        v_amount:=(v_item->>'compensation')::integer;
        if v_amount<1 or v_amount>100000 then raise exception 'invalid_garden_compensation'; end if;
        perform public.evolyn_apply_economy_delta(p_user_id,(now() at time zone 'America/Sao_Paulo')::date,0,0,0,v_amount,0,0,null);
        v_result:=v_result||jsonb_build_array(jsonb_build_object('type','leaves','amount',v_amount,'label',v_catalog.name,'compensated',true,'reason','acquired_before_opening'));
      elsif v_kind='plant_species' then
        perform public.ensure_myplant_initialized_atomic(p_user_id);
        insert into public.user_plants(user_id,species_id,display_name,reward_track_version)
          select p_user_id,id,name,2 from public.plant_species where slug=v_catalog.item_id returning id into v_id;
        insert into public.plant_passive_wallet(user_plant_id) values(v_id);
        v_result:=v_result||jsonb_build_array(v_item||jsonb_build_object('plant_id',v_id));
      else
        perform public.evolyn_apply_economy_delta(p_user_id,(now() at time zone 'America/Sao_Paulo')::date,0,0,0,0,0,0,v_catalog.item_id);
        v_result:=v_result||jsonb_build_array(v_item);
      end if;
    else raise exception 'invalid_garden_reward'; end if;
  end loop;
  return v_result;
end $$;

--
-- Name: garden_owns_item(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.garden_owns_item(p_user_id uuid, p_item_id text) RETURNS boolean
    LANGUAGE sql
    SET search_path TO ''
    AS $$
  select exists(select 1 from public.user_plants p join public.plant_species s on s.id=p.species_id where p.user_id=p_user_id and s.slug=p_item_id)
    or exists(select 1 from public.profiles p where p.id=p_user_id and coalesce(p.cosmeticos->'desbloqueados','[]'::jsonb) ? p_item_id);
$$;

--
-- Name: garden_prepare_gift_bonus(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.garden_prepare_gift_bonus() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare v_bonus jsonb;
begin
  if new.payload_version=1 and new.source_kind='growth' and new.growth_reward_day in (10,20,30) then
    v_bonus:=public.garden_roll_bonus(new.user_id,case when new.growth_reward_day=30 then 'day30' else 'growth' end);
    if jsonb_array_length(v_bonus)>0 then
      update public.plant_gifts set payload_version=2,reward_payload=reward_payload||jsonb_build_object('bonus_rewards',v_bonus) where id=new.id;
    end if;
  else v_bonus:=coalesce(new.reward_payload->'bonus_rewards','[]'::jsonb); end if;
  insert into public.plant_collection_reservations(user_id,item_id,gift_id)
    select new.user_id,r->>'item_id',new.id from jsonb_array_elements(coalesce(v_bonus,'[]'::jsonb)) r where r->>'type' in ('plant_species','plant_cosmetic');
  return new;
end $$;

--
-- Name: garden_roll_bonus(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.garden_roll_bonus(p_user_id uuid, p_source text) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare v_chance integer; v_item public.plant_collection_catalog%rowtype; v_eligible text[]; v_rarity text; v_category text; v_total numeric; v_roll numeric; v_full boolean:=false;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  if not (select enabled from public.plant_collection_config where id) then return '[]'::jsonb; end if;
  if p_source not in ('daily','nutrition','level','mega','growth','care','day30') then raise exception 'invalid_garden_bonus_source'; end if;
  if p_source<>'day30' then
    select (bonus_chances->>p_source)::integer into v_chance from public.plant_collection_config where id;
    if floor(random()*10000)>=v_chance then return '[]'::jsonb; end if;
  end if;
  perform public.ensure_myplant_initialized_atomic(p_user_id);
  select array_agg(c.item_id) into v_eligible from public.plant_collection_catalog c
    where c.enabled and c.price>0 and (p_source<>'day30' or c.category='species')
      and not public.garden_owns_item(p_user_id,c.item_id)
      and not exists(select 1 from public.plant_collection_reservations r where r.user_id=p_user_id and r.item_id=c.item_id);
  if v_eligible is null then
    if p_source='day30' then return jsonb_build_array(jsonb_build_object('type','leaves','amount',1000,'label','Coleção de árvores','compensated',true,'reason','no_unowned_unreserved_species')); end if;
    v_full:=true;
    select array_agg(item_id) into v_eligible from public.plant_collection_catalog where enabled and price>0;
  end if;
  select sum(weight) into v_total from (values('comum',5500),('raro',2700),('epico',1200),('lendario',450),('mitico',140),('secreto',10)) w(rarity,weight)
    where exists(select 1 from public.plant_collection_catalog c where c.item_id=any(v_eligible) and c.rarity=w.rarity);
  v_roll:=random()*v_total;
  select rarity into v_rarity from (
    select w.rarity,sum(weight) over(order by weight desc,rarity) cumulative
    from (values('comum',5500),('raro',2700),('epico',1200),('lendario',450),('mitico',140),('secreto',10)) w(rarity,weight)
    where exists(select 1 from public.plant_collection_catalog c where c.item_id=any(v_eligible) and c.rarity=w.rarity)
  ) weights where cumulative>v_roll order by cumulative limit 1;
  select sum(weight) into v_total from (values('species',2500),('tree',1500),('ground',2500),('leaves',2000),('theme',1500)) w(category,weight)
    where exists(select 1 from public.plant_collection_catalog c where c.item_id=any(v_eligible) and c.rarity=v_rarity and c.category=w.category);
  v_roll:=random()*v_total;
  select category into v_category from (
    select w.category,sum(weight) over(order by weight desc,category) cumulative
    from (values('species',2500),('tree',1500),('ground',2500),('leaves',2000),('theme',1500)) w(category,weight)
    where exists(select 1 from public.plant_collection_catalog c where c.item_id=any(v_eligible) and c.rarity=v_rarity and c.category=w.category)
  ) weights where cumulative>v_roll order by cumulative limit 1;
  select * into v_item from public.plant_collection_catalog where item_id=any(v_eligible) and rarity=v_rarity and category=v_category order by random() limit 1;
  if v_full then return jsonb_build_array(jsonb_build_object('type','leaves','amount',floor(v_item.price*0.25),'label',v_item.name,'rarity',v_item.rarity,'compensated',true,'reason','collection_complete')); end if;
  return jsonb_build_array(jsonb_build_object('type',case when v_item.category='species' then 'plant_species' else 'plant_cosmetic' end,
    'item_id',v_item.item_id,'label',v_item.name,'rarity',v_item.rarity,'amount',1,'price_snapshot',v_item.price,'compensation',floor(v_item.price*0.25),'odds_version',2));
end $$;

--
-- Name: harvest_myplant_pending_leaves_atomic(uuid, date, uuid[], uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.harvest_myplant_pending_leaves_atomic(p_user_id uuid, p_day_key date, p_leaf_ids uuid[], p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO ''
    AS $$ select public.harvest_myplant_pending_leaves_v2_atomic(p_user_id,p_day_key,p_leaf_ids,p_idempotency_key,null,null); $$;

--
-- Name: harvest_myplant_pending_leaves_v2_atomic(uuid, date, uuid[], uuid, uuid, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.harvest_myplant_pending_leaves_v2_atomic(p_user_id uuid, p_day_key date, p_leaf_ids uuid[], p_idempotency_key uuid, p_plant_id uuid, p_revision bigint) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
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
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_existing from public.plant_passive_harvest_executions
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then if (p_plant_id is not null and v_existing.user_plant_id<>p_plant_id) or (select array_agg(id order by id) from unnest(v_existing.leaf_ids) id) is distinct from (select array_agg(id order by id) from unnest(p_leaf_ids) id) then raise exception 'idempotency_payload_changed'; end if; return v_existing.result_snapshot || jsonb_build_object('status', 'already_claimed'); end if;

  if p_leaf_ids is null or cardinality(p_leaf_ids) < 1 or cardinality(p_leaf_ids) > 100
     or exists (select 1 from unnest(p_leaf_ids) as requested(id) where requested.id is null) then
    raise exception using errcode = '22023', message = 'invalid_harvest_request';
  end if;
  select count(distinct requested.id)::integer into v_unique_count
  from unnest(p_leaf_ids) as requested(id);
  if v_unique_count <> cardinality(p_leaf_ids) then
    raise exception using errcode = '22023', message = 'duplicate_harvest_leaf';
  end if;

  perform public.myplant_assert_active(p_user_id,p_plant_id,p_revision);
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

--
-- Name: mark_quest_rewarded(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mark_quest_rewarded(p_user_id uuid, p_quest_id text, p_period_key text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update public.quest_claims
  set rewarded_at = coalesce(rewarded_at, now())
  where user_id = p_user_id
    and quest_id = p_quest_id
    and period_key = p_period_key
    and rewarded_at is null;
end;
$$;

--
-- Name: match_streak_record_atomic(uuid, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.match_streak_record_atomic(p_user_id uuid, p_today date) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_gam jsonb;
  v_cos jsonb;
  v_current integer;
  v_record integer;
  v_balance integer;
  v_cost constant integer := 10000;
begin
  select coalesce(gamificacao, '{}'::jsonb), coalesce(cosmeticos, '{}'::jsonb)
  into v_gam, v_cos from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  v_current := greatest(0, coalesce((v_gam->>'streak_atual')::integer, 0));
  v_record := greatest(0, coalesce((v_gam->>'streak_maior')::integer, 0));
  if v_current >= v_record then return jsonb_build_object('status', 'already_at_record'); end if;
  v_balance := greatest(0, coalesce((v_cos->>'moedas')::integer, 0));
  if v_balance < v_cost then raise exception using errcode = 'P0001', message = 'insufficient_leaves'; end if;
  v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_balance - v_cost), true);
  v_gam := jsonb_set(v_gam, '{streak_atual}', to_jsonb(v_record), true);
  v_gam := jsonb_set(v_gam, '{streak_recovery_anchor}', jsonb_build_object('recovered_at', p_today, 'base_streak', v_record), true);
  v_gam := jsonb_set(v_gam, '{streak_recovery_offer}', 'null'::jsonb, true);
  update public.profiles set gamificacao = v_gam, cosmeticos = v_cos, updated_at = now() where id = p_user_id;
  return jsonb_build_object(
    'status', 'matched', 'streak_atual', v_record, 'spent', v_cost,
    'balance_after', v_balance - v_cost
  );
end;
$$;

--
-- Name: merge_gamification_derived_state(uuid, jsonb, jsonb, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.merge_gamification_derived_state(p_user_id uuid, p_gamification_patch jsonb, p_xp_diario jsonb, p_frozen_delta integer DEFAULT 0) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_gam jsonb;
  v_xp_day jsonb;
  v_inv jsonb;
  v_items jsonb;
  v_frozen_current integer;
  v_frozen_next integer;
begin
  select coalesce(gamificacao, '{}'::jsonb), coalesce(xp_diario, '{}'::jsonb),
    coalesce(inventario, '{"itens":[]}'::jsonb)
  into v_gam, v_xp_day, v_inv
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;

  -- Only derived keys are supplied by the server. Economy-owned keys already
  -- present in gamificacao remain untouched by this merge.
  v_gam := v_gam || coalesce(p_gamification_patch, '{}'::jsonb);

  if coalesce(p_xp_diario->>'data_reset', '') > coalesce(v_xp_day->>'data_reset', '') then
    v_xp_day := p_xp_diario;
  elsif coalesce(p_xp_diario->>'data_reset', '') = coalesce(v_xp_day->>'data_reset', '') then
    -- The locked database values win for counters; the desired object only
    -- supplies defaults missing from legacy rows.
    v_xp_day := coalesce(p_xp_diario, '{}'::jsonb) || v_xp_day;
  end if;

  if p_frozen_delta <> 0 then
    select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
    into v_frozen_current
    from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
    where item->>'item_id' in ('frozen_streak', 'energy_drink');
    v_frozen_next := greatest(0, least(99, v_frozen_current + p_frozen_delta));
    select coalesce(jsonb_agg(item), '[]'::jsonb) into v_items
    from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
    where item->>'item_id' not in ('frozen_streak', 'energy_drink');
    if v_frozen_next > 0 then
      v_items := v_items || jsonb_build_array(
        jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_frozen_next)
      );
    end if;
    v_inv := jsonb_set(v_inv, '{itens}', v_items, true);
  end if;

  update public.profiles set gamificacao = v_gam, xp_diario = v_xp_day,
    inventario = v_inv, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object('gamificacao', v_gam, 'xp_diario', v_xp_day, 'inventario', v_inv);
end;
$$;

--
-- Name: myplant_assert_active(uuid, uuid, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.myplant_assert_active(p_user_id uuid, p_plant_id uuid, p_revision bigint) RETURNS uuid
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare v_active uuid; v_revision bigint;
begin
  v_active:=public.ensure_myplant_initialized_atomic(p_user_id);
  select active_revision into v_revision from public.plant_collection_state where user_id=p_user_id;
  if p_plant_id is null and p_revision is null then
    if v_revision<>0 then raise exception 'client_update_required'; end if;
  elsif p_plant_id is null or p_revision is null or p_plant_id<>v_active or p_revision<>v_revision then
    raise exception 'plant_selection_changed';
  end if;
  return v_active;
end $$;

--
-- Name: myplant_home_atomic(uuid, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.myplant_home_atomic(p_user_id uuid, p_day_key date) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_care public.plant_account_care_days%rowtype;
  v_revision bigint;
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
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;
  perform public.ensure_myplant_initialized_atomic(p_user_id);
  select * into v_settings from public.user_plant_settings where user_id=p_user_id;
  select * into v_plant from public.user_plants where user_id=p_user_id and equipped for update;
  select * into v_species from public.plant_species where id=v_plant.species_id;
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

  select * into v_care from public.plant_account_care_days where user_id=p_user_id and day_key=p_day_key;
  select active_revision into v_revision from public.plant_collection_state where user_id=p_user_id;
  return jsonb_build_object(
    'active_revision',v_revision,'server_now',now(),
    'active_seconds',v_plant.active_seconds_total+greatest(0,extract(epoch from(now()-v_plant.active_since))),
    'can_switch',v_care.care_plant_id is null or coalesce(v_care.care_completed,false),
    'collection_enabled',(select enabled from public.plant_collection_config where id),
    'plant_id', v_plant.id, 'species', v_species.slug, 'pot', v_pot.slug, 'growth_day', v_plant.growth_day,
    'total_water_ml', v_plant.total_water_ml, 'planted_at', v_plant.planted_at,
    'today', jsonb_build_object('day_key', p_day_key, 'water_ml',coalesce(v_care.water_ml,0),'goal_ml',coalesce(v_care.goal_ml,v_settings.daily_water_goal_ml),
      'percent',least(1,coalesce(v_care.water_ml,0)::numeric/coalesce(v_care.goal_ml,v_settings.daily_water_goal_ml)),
      'growth_awarded',coalesce(v_care.care_completed,false),'care_completed',coalesce(v_care.care_completed,false),
      'care_plant_id',v_care.care_plant_id,'care_plant_name',(select display_name from public.user_plants where id=v_care.care_plant_id)),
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
$$;

--
-- Name: purchase_folga_atomic(uuid, integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.purchase_folga_atomic(p_user_id uuid, p_price integer, p_max integer DEFAULT 2) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_cos jsonb;
  v_inv jsonb;
  v_balance integer;
  v_current integer;
  v_items jsonb;
begin
  if p_price <= 0 or p_max <= 0 then
    raise exception using errcode = 'P0001', message = 'invalid_folga_purchase';
  end if;

  select coalesce(cosmeticos, '{}'::jsonb), coalesce(inventario, '{"itens":[]}'::jsonb)
  into v_cos, v_inv
  from public.profiles where id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'profile_missing');
  end if;

  select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
  into v_current
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' in ('frozen_streak', 'energy_drink');

  if v_current >= p_max then
    return jsonb_build_object('status', 'full', 'folgas', v_current);
  end if;

  v_balance := greatest(0, coalesce((v_cos->>'moedas')::integer, 0));
  if v_balance < p_price then
    return jsonb_build_object('status', 'insufficient', 'balance', v_balance, 'folgas', v_current);
  end if;

  select coalesce(jsonb_agg(item), '[]'::jsonb)
  into v_items
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' not in ('frozen_streak', 'energy_drink');
  v_items := v_items || jsonb_build_array(jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_current + 1));

  update public.profiles
  set cosmeticos = jsonb_set(v_cos, '{moedas}', to_jsonb(v_balance - p_price), true),
      inventario = jsonb_set(v_inv, '{itens}', v_items, true),
      updated_at = now()
  where id = p_user_id;

  return jsonb_build_object('status', 'purchased', 'folgas', v_current + 1, 'balance', v_balance - p_price);
end;
$$;

--
-- Name: purchase_garden_item_atomic(uuid, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.purchase_garden_item_atomic(p_user_id uuid, p_item_id text, p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare v_item public.plant_collection_catalog%rowtype; v_cos jsonb; v_balance bigint; v_op public.plant_collection_operations%rowtype;
  v_input jsonb:=jsonb_build_object('action','purchase','item_id',p_item_id); v_result jsonb; v_rewards jsonb;
begin
  select cosmeticos into v_cos from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  select * into v_op from public.plant_collection_operations where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_op.input<>v_input then raise exception 'idempotency_payload_changed'; end if;
    return v_op.receipt||jsonb_build_object('status','already_applied');
  end if;
  if not(select enabled from public.plant_collection_config where id) then raise exception 'garden_collection_unavailable'; end if;
  select * into v_item from public.plant_collection_catalog where item_id=p_item_id and enabled and price>0;
  if not found then raise exception 'garden_item_unavailable'; end if;
  if public.garden_owns_item(p_user_id,p_item_id) then raise exception 'garden_item_already_owned'; end if;
  v_balance:=coalesce((v_cos->>'moedas')::bigint,0);
  if v_balance<v_item.price then raise exception 'insufficient_balance'; end if;
  update public.profiles set cosmeticos=jsonb_set(coalesce(cosmeticos,'{}'::jsonb),'{moedas}',to_jsonb(v_balance-v_item.price),true),updated_at=now() where id=p_user_id;
  v_rewards:=public.garden_grant_bonus(p_user_id,jsonb_build_array(jsonb_build_object('type',case when v_item.category='species' then 'plant_species' else 'plant_cosmetic' end,
    'item_id',v_item.item_id,'label',v_item.name,'rarity',v_item.rarity,'amount',1,'compensation',floor(v_item.price*0.25))));
  v_result:=jsonb_build_object('status','purchased','item_id',v_item.item_id,'price',v_item.price,'rewards',v_rewards,'balance_after',v_balance-v_item.price);
  insert into public.plant_collection_operations(user_id,idempotency_key,input,receipt) values(p_user_id,p_idempotency_key,v_input,v_result);
  return v_result;
end $$;

--
-- Name: purchase_myplant_phrase_slot_atomic(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.purchase_myplant_phrase_slot_atomic(p_user_id uuid, p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_existing public.plant_phrase_slot_purchases%rowtype;
  v_profile public.profiles%rowtype;
  v_settings public.user_plant_settings%rowtype;
  v_currency text;
  v_amount integer;
  v_slot integer;
  v_balance integer;
  v_cosmeticos jsonb;
  v_result jsonb;
begin
  if p_user_id is null or p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'invalid_phrase_slot_purchase';
  end if;

  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));

  select * into v_existing
  from public.plant_phrase_slot_purchases
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return v_existing.result_snapshot || jsonb_build_object('status', 'already_applied');
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  insert into public.user_plant_settings (user_id) values (p_user_id) on conflict do nothing;
  select * into v_settings from public.user_plant_settings where user_id = p_user_id for update;
  v_slot := v_settings.custom_phrase_capacity + 1;
  if v_slot > 15 then
    return jsonb_build_object('status', 'max_capacity', 'phrase_capacity', v_settings.custom_phrase_capacity);
  end if;

  select currency, amount into v_currency, v_amount
  from public.plant_phrase_slot_prices where slot = v_slot;
  if not found then
    raise exception using errcode = 'P0001', message = 'phrase_slot_price_missing';
  end if;

  if v_currency = 'leaves' then
    v_cosmeticos := coalesce(v_profile.cosmeticos, '{}'::jsonb);
    v_balance := greatest(0, coalesce((v_cosmeticos->>'moedas')::integer, 0));
  else
    v_balance := greatest(0, coalesce(v_profile.gems, 0));
  end if;
  if v_balance < v_amount then
    return jsonb_build_object(
      'status', 'insufficient_balance', 'slot', v_slot, 'currency', v_currency,
      'amount', v_amount, 'balance_after', v_balance,
      'phrase_capacity', v_settings.custom_phrase_capacity
    );
  end if;

  v_balance := v_balance - v_amount;
  if v_currency = 'leaves' then
    v_cosmeticos := pg_catalog.jsonb_set(v_cosmeticos, '{moedas}', pg_catalog.to_jsonb(v_balance), true);
    update public.profiles set cosmeticos = v_cosmeticos, updated_at = pg_catalog.now()
    where id = p_user_id;
  else
    update public.profiles set gems = v_balance, updated_at = pg_catalog.now()
    where id = p_user_id;
  end if;

  update public.user_plant_settings set
    custom_phrase_capacity = v_slot,
    updated_at = pg_catalog.now()
  where user_id = p_user_id returning * into v_settings;

  v_result := pg_catalog.jsonb_build_object(
    'status', 'purchased', 'slot', v_slot, 'currency', v_currency,
    'amount', v_amount, 'spent', v_amount, 'balance_after', v_balance,
    'phrase_capacity', v_settings.custom_phrase_capacity
  );
  insert into public.plant_phrase_slot_purchases (
    user_id, idempotency_key, slot, currency, amount, result_snapshot
  ) values (p_user_id, p_idempotency_key, v_slot, v_currency, v_amount, v_result);

  return v_result;
end;
$$;

--
-- Name: purchase_pet_atomic(uuid, text, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.purchase_pet_atomic(p_user_id uuid, p_unlock_key text, p_currency text, p_price integer) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $_$
declare
  v_cos jsonb;
  v_gems integer;
  v_leaves integer;
begin
  if p_price <= 0 or p_currency not in ('leaves', 'golden') or p_unlock_key !~ '^pet_[a-z]+$' then
    raise exception using errcode = 'P0001', message = 'invalid_pet_purchase';
  end if;

  select coalesce(cosmeticos, '{}'::jsonb), greatest(0, coalesce(gems, 0))
  into v_cos, v_gems
  from public.profiles where id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'profile_missing');
  end if;

  if exists (
    select 1 from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id)
    where owned.id = p_unlock_key
  ) then
    return jsonb_build_object('status', 'already_owned');
  end if;

  v_leaves := greatest(0, coalesce((v_cos->>'moedas')::integer, 0));
  if p_currency = 'leaves' then
    if v_leaves < p_price then
      return jsonb_build_object('status', 'insufficient', 'balance', v_leaves);
    end if;
    v_leaves := v_leaves - p_price;
    v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_leaves), true);
  else
    if v_gems < p_price then
      return jsonb_build_object('status', 'insufficient', 'balance', v_gems);
    end if;
    v_gems := v_gems - p_price;
  end if;

  v_cos := jsonb_set(v_cos, '{desbloqueados}', coalesce(v_cos->'desbloqueados', '[]'::jsonb) || to_jsonb(p_unlock_key), true);

  update public.profiles
  set cosmeticos = v_cos, gems = v_gems, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object('status', 'purchased', 'leaves', v_leaves, 'golden', v_gems);
end;
$_$;

--
-- Name: purchase_saved_workout_slot_atomic(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.purchase_saved_workout_slot_atomic(p_user_id uuid, p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_existing public.saved_workout_slot_purchases%rowtype;
  v_profile public.profiles%rowtype;
  v_workouts jsonb;
  v_slot_count integer;
  v_saved_count integer;
  v_balance integer;
  v_result jsonb;
begin
  if p_user_id is null or p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'invalid_saved_workout_slot_purchase';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 8531));

  select * into v_existing
  from public.saved_workout_slot_purchases
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return v_existing.result_snapshot || pg_catalog.jsonb_build_object('status', 'already_applied');
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  v_workouts := coalesce(v_profile.dados_salvos->'treinos_salvos', '[]'::jsonb);
  v_saved_count := case
    when pg_catalog.jsonb_typeof(v_workouts) = 'array' then pg_catalog.jsonb_array_length(v_workouts)
    else 0
  end;
  v_slot_count := greatest(
    1,
    least(3, greatest(coalesce(v_profile.saved_workout_slots, 1), greatest(1, v_saved_count)))
  );

  if v_slot_count >= 3 or v_saved_count >= 3 then
    return pg_catalog.jsonb_build_object('status', 'max_capacity', 'workout_slots', v_slot_count);
  end if;

  v_balance := greatest(0, coalesce(v_profile.gems, 0));
  if v_balance < 1000 then
    return pg_catalog.jsonb_build_object(
      'status', 'insufficient_balance', 'amount', 1000,
      'currency', 'golden_leaves', 'balance_after', v_balance,
      'workout_slots', v_slot_count
    );
  end if;

  v_balance := v_balance - 1000;
  v_slot_count := v_slot_count + 1;
  update public.profiles set
    gems = v_balance,
    saved_workout_slots = v_slot_count,
    updated_at = pg_catalog.now()
  where id = p_user_id returning * into v_profile;

  v_result := pg_catalog.jsonb_build_object(
    'status', 'purchased',
    'slot', v_slot_count,
    'currency', 'golden_leaves',
    'amount', 1000,
    'balance_after', v_balance,
    'workout_slots', v_slot_count
  );
  insert into public.saved_workout_slot_purchases (
    user_id, idempotency_key, slot, currency, amount, result_snapshot
  ) values (p_user_id, p_idempotency_key, v_slot_count, 'golden_leaves', 1000, v_result);

  return v_result;
end;
$$;

--
-- Name: purchase_shop_item_atomic(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.purchase_shop_item_atomic(p_user_id uuid, p_item_id text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_cos jsonb;
  v_price integer;
  v_balance integer;
begin
  v_price := case p_item_id
    when 'som_pop' then 1
    when 'som_retro' then 3
    when 'som_pixel' then 6
    when 'som_metal' then 6
    when 'som_epico' then 9
    when 'som_bolha' then 2
    when 'som_treino' then 4
    when 'som_boss' then 7
    when 'som_noturno' then 7
    when 'som_vitoria' then 10
    else null
  end;
  if v_price is null then
    raise exception using errcode = 'P0001', message = 'shop_item_not_for_sale';
  end if;

  select coalesce(cosmeticos, '{}'::jsonb)
  into v_cos
  from public.profiles
  where id = p_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  if exists (
    select 1 from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id)
    where owned.id = p_item_id
  ) then
    return jsonb_build_object(
      'status', 'already_owned', 'item_id', p_item_id,
      'spent', 0, 'balance_after', greatest(0, coalesce((v_cos->>'moedas')::integer, 0))
    );
  end if;

  v_balance := greatest(0, coalesce((v_cos->>'moedas')::integer, 0));
  if v_balance < v_price then
    raise exception using errcode = 'P0001', message = 'insufficient_leaves';
  end if;

  v_balance := v_balance - v_price;
  v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_balance), true);
  v_cos := jsonb_set(
    v_cos,
    '{desbloqueados}',
    coalesce(v_cos->'desbloqueados', '[]'::jsonb) || jsonb_build_array(p_item_id),
    true
  );
  update public.profiles set cosmeticos = v_cos, updated_at = now() where id = p_user_id;

  return jsonb_build_object(
    'status', 'purchased', 'item_id', p_item_id,
    'spent', v_price, 'balance_after', v_balance, 'cosmeticos', v_cos
  );
end;
$$;

SET LOCAL default_tablespace = '';

--
-- Name: active_days; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.active_days (
    user_id uuid NOT NULL,
    day_key date NOT NULL,
    first_source text NOT NULL,
    sources text[] DEFAULT '{}'::text[] NOT NULL,
    first_at timestamp with time zone NOT NULL
);

--
-- Name: record_valid_daily_action(uuid, text, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_valid_daily_action(p_user_id uuid, p_source text, p_at timestamp with time zone DEFAULT now()) RETURNS public.active_days
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_day date;
  v_row public.active_days;
begin
  v_day := (p_at at time zone 'America/Sao_Paulo')::date;
  insert into public.active_days (user_id, day_key, first_source, sources, first_at)
  values (p_user_id, v_day, p_source, array[p_source], p_at)
  on conflict (user_id, day_key) do update
    set sources = case
      when public.active_days.sources @> array[excluded.first_source]
      then public.active_days.sources
      else public.active_days.sources || excluded.first_source
    end
  returning * into v_row;
  return v_row;
end;
$$;

--
-- Name: record_valid_daily_action_with_status(uuid, text, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_valid_daily_action_with_status(p_user_id uuid, p_source text, p_at timestamp with time zone DEFAULT now()) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_day date := (p_at at time zone 'America/Sao_Paulo')::date;
  v_row public.active_days;
  v_affected integer := 0;
  v_created boolean := false;
  v_source_added boolean := false;
begin
  insert into public.active_days (user_id, day_key, first_source, sources, first_at)
  values (p_user_id, v_day, p_source, array[p_source], p_at)
  on conflict (user_id, day_key) do nothing
  returning * into v_row;
  get diagnostics v_affected = row_count;

  if v_affected = 1 then
    v_created := true;
    v_source_added := true;
  else
    update public.active_days
    set sources = sources || p_source
    where user_id = p_user_id
      and day_key = v_day
      and not (sources @> array[p_source])
    returning * into v_row;
    get diagnostics v_affected = row_count;
    v_source_added := v_affected = 1;

    if v_affected = 0 then
      select * into v_row
      from public.active_days
      where user_id = p_user_id and day_key = v_day;
    end if;
  end if;

  return jsonb_build_object(
    'day', to_jsonb(v_row),
    'created_day', v_created,
    'source_added', v_source_added
  );
end;
$$;

--
-- Name: recover_streak_atomic(uuid, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.recover_streak_atomic(p_user_id uuid, p_today date) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_gam jsonb;
  v_cos jsonb;
  v_offer jsonb;
  v_cost integer;
  v_days integer;
  v_balance integer;
  v_receipt jsonb;
begin
  select coalesce(gamificacao, '{}'::jsonb), coalesce(cosmeticos, '{}'::jsonb)
  into v_gam, v_cos from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  v_offer := v_gam->'streak_recovery_offer';
  if v_offer is null or v_offer = 'null'::jsonb then
    return jsonb_build_object('status', 'no_offer');
  end if;
  v_cost := greatest(0, coalesce((v_offer->>'custo_coins')::integer, 0));
  v_days := greatest(0, coalesce((v_offer->>'dias_perdidos')::integer, 0));
  v_balance := greatest(0, coalesce((v_cos->>'moedas')::integer, 0));
  if v_cost <= 0 or v_days <= 0 then
    raise exception using errcode = 'P0001', message = 'invalid_recovery_offer';
  end if;
  if v_balance < v_cost then
    raise exception using errcode = 'P0001', message = 'insufficient_leaves';
  end if;

  v_receipt := jsonb_build_object(
    'perdido_em', v_offer->>'perdido_em', 'dias_restaurados', v_days,
    'custo_coins', v_cost, 'recuperado_em', now()
  );
  v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_balance - v_cost), true);
  v_gam := jsonb_set(v_gam, '{streak_atual}', to_jsonb(v_days), true);
  v_gam := jsonb_set(v_gam, '{streak_maior}', to_jsonb(greatest(coalesce((v_gam->>'streak_maior')::integer, 0), v_days)), true);
  v_gam := jsonb_set(v_gam, '{streak_recovery_offer}', 'null'::jsonb, true);
  v_gam := jsonb_set(v_gam, '{streak_recovery_anchor}', jsonb_build_object('recovered_at', p_today, 'base_streak', v_days), true);
  v_gam := jsonb_set(v_gam, '{streak_recoveries}', coalesce(v_gam->'streak_recoveries', '[]'::jsonb) || jsonb_build_array(v_receipt), true);
  update public.profiles set gamificacao = v_gam, cosmeticos = v_cos, updated_at = now() where id = p_user_id;
  return jsonb_build_object(
    'status', 'recovered', 'streak_atual', v_days, 'spent', v_cost,
    'balance_after', v_balance - v_cost
  );
end;
$$;

--
-- Name: redeem_reward_code_atomic(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.redeem_reward_code_atomic(p_user_id uuid, p_code text) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_code public.reward_codes%rowtype;
  v_inserted integer;
begin
  select * into v_code from public.reward_codes where code = lower(trim(p_code)) for update;
  if not found or not v_code.active or (v_code.expires_at is not null and v_code.expires_at < now())
    or (v_code.max_uses is not null and v_code.uses >= v_code.max_uses) then
    return jsonb_build_object('status', 'invalid');
  end if;
  insert into public.reward_code_redemptions (user_id, code) values (p_user_id, v_code.code)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return jsonb_build_object('status', 'already_redeemed');
  end if;
  update public.reward_codes set uses = uses + 1 where code = v_code.code;
  return jsonb_build_object('status', 'redeemed',
    'reward', jsonb_build_object('leaves', v_code.leaves, 'golden', v_code.golden, 'xp', v_code.xp,
      'frozen', v_code.frozen, 'cosmetic_id', v_code.cosmetic_id),
    'wallet', public.evolyn_wallet_grant(p_user_id, v_code.xp, v_code.leaves, v_code.golden, v_code.frozen, v_code.cosmetic_id));
end;
$$;

--
-- Name: replace_google_calendar_connection_identity(uuid, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.replace_google_calendar_connection_identity(p_user_id uuid, p_google_account_sub text, p_google_account_email text, p_encrypted_refresh_token text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  existing public.google_calendar_connections%rowtype;
  account_changed boolean := false;
  now_at timestamptz := now();
begin
  if nullif(trim(p_google_account_sub), '') is null
    or nullif(trim(p_google_account_email), '') is null
    or nullif(trim(p_encrypted_refresh_token), '') is null then
    raise exception 'invalid_google_calendar_identity';
  end if;

  select * into existing
  from public.google_calendar_connections
  where user_id = p_user_id
  for update;

  if found then
    account_changed := case
      when existing.google_account_sub is not null
        then existing.google_account_sub <> p_google_account_sub
      else lower(existing.google_account_email) <> lower(p_google_account_email)
    end;
  end if;

  if account_changed then
    -- These rows belong to the previous Google identity. Do not attempt a
    -- remote delete with credentials from the newly connected account.
    delete from public.google_calendar_imports where user_id = p_user_id;
    delete from public.google_calendar_event_links where user_id = p_user_id;
  end if;

  insert into public.google_calendar_connections (
    user_id,
    google_account_sub,
    google_account_email,
    encrypted_refresh_token,
    selected_calendar_id,
    selected_calendar_name,
    next_sync_token,
    sync_enabled,
    sync_activities,
    sync_routines,
    sync_workout,
    sync_reminders,
    reauthorization_required,
    connected_at,
    updated_at
  ) values (
    p_user_id,
    p_google_account_sub,
    p_google_account_email,
    p_encrypted_refresh_token,
    null,
    null,
    null,
    false,
    false,
    false,
    false,
    false,
    false,
    now_at,
    now_at
  )
  on conflict (user_id) do update set
    google_account_sub = excluded.google_account_sub,
    google_account_email = excluded.google_account_email,
    encrypted_refresh_token = excluded.encrypted_refresh_token,
    selected_calendar_id = case
      when account_changed then null
      else google_calendar_connections.selected_calendar_id
    end,
    selected_calendar_name = case
      when account_changed then null
      else google_calendar_connections.selected_calendar_name
    end,
    next_sync_token = null,
    reauthorization_required = false,
    connected_at = now_at,
    updated_at = now_at;

  return account_changed;
end;
$$;

--
-- Name: save_workout_completion_feedback(uuid, uuid, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_workout_completion_feedback(p_user_id uuid, p_workout_history_id uuid, p_effort text, p_pain_reported boolean) RETURNS boolean
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_rows integer;
begin
  if p_effort is not null and p_effort not in ('easy', 'adequate', 'difficult') then
    raise exception 'invalid workout effort' using errcode = '22023';
  end if;

  insert into public.workout_completion_feedback (
    workout_history_id, usuario_id, effort, pain_reported
  )
  select p_workout_history_id, p_user_id, p_effort, coalesce(p_pain_reported, false)
  where exists (
    select 1 from public.workout_history h
    where h.id = p_workout_history_id and h.usuario_id = p_user_id
  )
  on conflict (workout_history_id) do update
  set effort = excluded.effort,
      pain_reported = excluded.pain_reported,
      updated_at = now()
  where public.workout_completion_feedback.usuario_id = p_user_id;

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

--
-- Name: update_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

--
-- Name: nutrition_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nutrition_profiles (
    user_id uuid NOT NULL,
    goal text DEFAULT 'track'::text NOT NULL,
    target_mode text DEFAULT 'none'::text NOT NULL,
    calorie_target integer,
    protein_target_g numeric(8,2),
    carbs_target_g numeric(8,2),
    fat_target_g numeric(8,2),
    activity_factor numeric(4,2),
    setup_completed_at timestamp with time zone,
    preferences jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT nutrition_profiles_goal_check CHECK ((goal = ANY (ARRAY['maintain'::text, 'gain'::text, 'lose'::text, 'track'::text]))),
    CONSTRAINT nutrition_profiles_target_mode_check CHECK ((target_mode = ANY (ARRAY['none'::text, 'manual'::text, 'estimated'::text])))
);

--
-- Name: upsert_nutrition_profile_patch(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.upsert_nutrition_profile_patch(p_user_id uuid, p_patch jsonb) RETURNS SETOF public.nutrition_profiles
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_patch jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if jsonb_typeof(v_patch) <> 'object' then
    raise exception 'invalid_profile_patch';
  end if;
  if v_patch ? 'preferences' and jsonb_typeof(v_patch -> 'preferences') <> 'object' then
    raise exception 'invalid_preferences_patch';
  end if;

  return query
  insert into public.nutrition_profiles as current_profile (
    user_id,
    goal,
    target_mode,
    calorie_target,
    protein_target_g,
    carbs_target_g,
    fat_target_g,
    activity_factor,
    setup_completed_at,
    preferences
  ) values (
    p_user_id,
    coalesce(v_patch ->> 'goal', 'track'),
    coalesce(v_patch ->> 'target_mode', 'none'),
    (v_patch ->> 'calorie_target')::integer,
    (v_patch ->> 'protein_target_g')::numeric,
    (v_patch ->> 'carbs_target_g')::numeric,
    (v_patch ->> 'fat_target_g')::numeric,
    (v_patch ->> 'activity_factor')::numeric,
    (v_patch ->> 'setup_completed_at')::timestamptz,
    coalesce(v_patch -> 'preferences', '{}'::jsonb)
  )
  on conflict (user_id) do update set
    goal = case when v_patch ? 'goal' then excluded.goal else current_profile.goal end,
    target_mode = case when v_patch ? 'target_mode' then excluded.target_mode else current_profile.target_mode end,
    calorie_target = case when v_patch ? 'calorie_target' then excluded.calorie_target else current_profile.calorie_target end,
    protein_target_g = case when v_patch ? 'protein_target_g' then excluded.protein_target_g else current_profile.protein_target_g end,
    carbs_target_g = case when v_patch ? 'carbs_target_g' then excluded.carbs_target_g else current_profile.carbs_target_g end,
    fat_target_g = case when v_patch ? 'fat_target_g' then excluded.fat_target_g else current_profile.fat_target_g end,
    activity_factor = case when v_patch ? 'activity_factor' then excluded.activity_factor else current_profile.activity_factor end,
    setup_completed_at = case when v_patch ? 'setup_completed_at' then excluded.setup_completed_at else current_profile.setup_completed_at end,
    preferences = case
      when v_patch ? 'preferences' then current_profile.preferences || excluded.preferences
      else current_profile.preferences
    end
  returning current_profile.*;
end;
$$;

--
-- Name: upsert_push_subscription_atomic(uuid, text, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.upsert_push_subscription_atomic(p_user_id uuid, p_endpoint text, p_p256dh text, p_auth text, p_time_zone text DEFAULT 'America/Sao_Paulo'::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_id uuid;
  v_owner uuid;
  v_tz text := coalesce(nullif(trim(p_time_zone), ''), 'America/Sao_Paulo');
begin
  if p_endpoint is null or length(trim(p_endpoint)) = 0 then
    raise exception 'endpoint_required';
  end if;

  -- Serializa por endpoint na transação (evita intercalação SELECT/DELETE/INSERT).
  perform pg_advisory_xact_lock(hashtextextended(p_endpoint, 0));

  select id, user_id into v_id, v_owner
  from public.push_subscriptions
  where endpoint = p_endpoint
  for update;

  if found then
    if v_owner is distinct from p_user_id then
      -- Troca de dono: apaga row (CASCADE limpa push_delivery_log) e recria.
      delete from public.push_subscriptions where id = v_id;
      insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, time_zone, atualizada_em)
      values (p_user_id, p_endpoint, p_p256dh, p_auth, v_tz, now())
      returning id into v_id;
    else
      update public.push_subscriptions
      set p256dh = p_p256dh,
          auth = p_auth,
          time_zone = v_tz,
          atualizada_em = now()
      where id = v_id;
    end if;
  else
    insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, time_zone, atualizada_em)
    values (p_user_id, p_endpoint, p_p256dh, p_auth, v_tz, now())
    returning id into v_id;
  end if;

  return v_id;
end;
$$;

--
-- Name: water_myplant_atomic(uuid, date, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.water_myplant_atomic(p_user_id uuid, p_day_key date, p_amount_ml integer, p_idempotency_key uuid) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO ''
    AS $$
  select public.water_myplant_v2_atomic(p_user_id,p_day_key,p_amount_ml,p_idempotency_key,null,null);
$$;

--
-- Name: water_myplant_v2_atomic(uuid, date, integer, uuid, uuid, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.water_myplant_v2_atomic(p_user_id uuid, p_day_key date, p_amount_ml integer, p_idempotency_key uuid, p_plant_id uuid, p_revision bigint) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare v_active uuid; v_plant public.user_plants%rowtype; v_care public.plant_account_care_days%rowtype;
  v_settings public.user_plant_settings%rowtype; v_old public.plant_water_logs%rowtype; v_op public.plant_collection_operations%rowtype;
  v_input jsonb:=jsonb_build_object('action','water','plant_id',p_plant_id,'revision',p_revision,'amount_ml',p_amount_ml);
  v_result jsonb; v_growth boolean:=false; v_transition boolean:=false; v_bonus jsonb:='[]'::jsonb;
  v_core integer:=0; v_config public.plant_gift_config%rowtype; v_gift uuid;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,7319));
  select * into v_op from public.plant_collection_operations where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_op.input<>v_input then raise exception 'idempotency_payload_changed'; end if;
    return v_op.receipt||jsonb_build_object('status','already_applied');
  end if;
  select * into v_old from public.plant_water_logs where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_old.amount_ml<>p_amount_ml or (p_plant_id is not null and p_plant_id<>v_old.user_plant_id) then raise exception 'idempotency_payload_changed'; end if;
    return jsonb_build_object('status','already_applied','amount_ml',v_old.amount_ml,'growth_advanced',v_old.growth_advanced,
      'care_plant_id',v_old.user_plant_id,'gift_created',exists(select 1 from public.plant_gifts where user_id=p_user_id and create_idempotency_key=p_idempotency_key));
  end if;
  if p_day_key<>(now() at time zone 'America/Sao_Paulo')::date then raise exception 'invalid_care_day'; end if;
  v_active:=public.myplant_assert_active(p_user_id,p_plant_id,p_revision);
  select * into v_settings from public.user_plant_settings where user_id=p_user_id;
  if p_amount_ml not in (150,200,250,300,350,500) or p_amount_ml<>v_settings.cup_size_ml then raise exception 'water_amount_must_match_configured_cup'; end if;
  insert into public.plant_account_care_days(user_id,day_key,care_plant_id,goal_ml)
    values(p_user_id,p_day_key,v_active,v_settings.daily_water_goal_ml) on conflict do nothing;
  select * into v_care from public.plant_account_care_days where user_id=p_user_id and day_key=p_day_key for update;
  if v_care.water_ml>=v_care.goal_ml then raise exception 'daily_water_complete'; end if;
  perform public.myplant_home_atomic(p_user_id,p_day_key);
  select * into v_plant from public.user_plants where id=v_care.care_plant_id and user_id=p_user_id for update;
  v_care.water_ml:=v_care.water_ml+p_amount_ml;
  if not v_care.care_completed and v_care.water_ml>=ceil(v_care.goal_ml*0.8) then
    v_transition:=true; v_care.care_completed:=true;
    if v_plant.growth_day<30 then v_growth:=true; end if;
    v_care.growth_increment_awarded:=v_growth;
    v_bonus:=public.garden_roll_bonus(p_user_id,'care');
    v_care.bonus_resolved:=true;
  end if;
  update public.plant_account_care_days set water_ml=v_care.water_ml,care_completed=v_care.care_completed,
    growth_increment_awarded=v_care.growth_increment_awarded,bonus_resolved=v_care.bonus_resolved where user_id=p_user_id and day_key=p_day_key;
  insert into public.plant_daily_progress(user_plant_id,day_key,water_ml,growth_awarded,growth_awarded_at)
    values(v_plant.id,p_day_key,v_care.water_ml,v_care.care_completed,case when v_care.care_completed then now() end)
    on conflict(user_plant_id,day_key) do update set water_ml=excluded.water_ml,growth_awarded=excluded.growth_awarded,
      growth_awarded_at=coalesce(public.plant_daily_progress.growth_awarded_at,excluded.growth_awarded_at),updated_at=now();
  update public.user_plants set growth_day=growth_day+case when v_growth then 1 else 0 end,total_water_ml=total_water_ml+p_amount_ml,
    last_watered_at=now(),updated_at=now() where id=v_plant.id;
  insert into public.plant_water_logs(user_id,user_plant_id,day_key,amount_ml,idempotency_key,growth_advanced)
    values(p_user_id,v_plant.id,p_day_key,p_amount_ml,p_idempotency_key,v_growth);
  select * into v_config from public.plant_gift_config where source_kind='watering';
  if floor(random()*10000)<v_config.chance_basis_points then
    v_core:=v_config.min_leaves+floor(random()*(v_config.max_leaves-v_config.min_leaves+1))::integer;
  end if;
  if v_core>0 or jsonb_array_length(v_bonus)>0 then
    insert into public.plant_gifts(user_id,user_plant_id,source_kind,gift_kind,source_key,reward_payload,payload_version,create_idempotency_key)
      values(p_user_id,v_plant.id,'watering','watering',p_idempotency_key::text,
        jsonb_build_object('leaves',v_core,'golden_leaves',0,'bonus_rewards',v_bonus),2,p_idempotency_key) returning id into v_gift;
  end if;
  perform public.record_valid_daily_action_with_status(p_user_id,'myplant_watered',now());
  v_result:=jsonb_build_object('status','watered','amount_ml',p_amount_ml,'growth_advanced',v_growth,'care_completed',v_care.care_completed,
    'care_plant_id',v_plant.id,'gift_created',v_gift is not null);
  insert into public.plant_collection_operations(user_id,idempotency_key,input,receipt) values(p_user_id,p_idempotency_key,v_input,v_result);
  return v_result;
end $$;

--
-- Name: write_user_nutrition_recipe(uuid, uuid, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.write_user_nutrition_recipe(p_user_id uuid, p_recipe_id uuid, p_patch jsonb, p_items jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_recipe public.nutrition_recipes%rowtype;
  v_item jsonb;
  v_position integer := 0;
  v_food_id uuid;
begin
  if p_recipe_id is null then
    insert into public.nutrition_recipes (
      owner_user_id, source, name, description, servings, prep_minutes,
      difficulty, meal_types, tags, instructions, verified
    ) values (
      p_user_id, 'user', trim(p_patch->>'name'), p_patch->>'description',
      greatest(0.01, coalesce((p_patch->>'servings')::numeric, 1)),
      (p_patch->>'prep_minutes')::integer, coalesce(nullif(p_patch->>'difficulty', ''), 'easy'),
      coalesce(array(select jsonb_array_elements_text(p_patch->'meal_types')), '{}'::text[]),
      coalesce(array(select jsonb_array_elements_text(p_patch->'tags')), '{}'::text[]),
      coalesce(p_patch->'instructions', '[]'::jsonb), false
    ) returning * into v_recipe;
  else
    select * into v_recipe from public.nutrition_recipes
    where id = p_recipe_id and owner_user_id = p_user_id and source = 'user'
    for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'recipe_not_found';
    end if;
    update public.nutrition_recipes set
      name = case when p_patch ? 'name' then trim(p_patch->>'name') else name end,
      description = case when p_patch ? 'description' then p_patch->>'description' else description end,
      servings = case when p_patch ? 'servings' then greatest(0.01, (p_patch->>'servings')::numeric) else servings end,
      prep_minutes = case when p_patch ? 'prep_minutes' then (p_patch->>'prep_minutes')::integer else prep_minutes end,
      difficulty = case when p_patch ? 'difficulty' then p_patch->>'difficulty' else difficulty end,
      meal_types = case when p_patch ? 'meal_types' then array(select jsonb_array_elements_text(p_patch->'meal_types')) else meal_types end,
      tags = case when p_patch ? 'tags' then array(select jsonb_array_elements_text(p_patch->'tags')) else tags end,
      instructions = case when p_patch ? 'instructions' then p_patch->'instructions' else instructions end
    where id = p_recipe_id returning * into v_recipe;
  end if;

  if p_items is not null then
    if jsonb_typeof(p_items) <> 'array' then
      raise exception using errcode = 'P0001', message = 'invalid_recipe_items';
    end if;
    for v_item in select value from jsonb_array_elements(p_items)
    loop
      v_food_id := (v_item->>'food_id')::uuid;
      if not exists (
        select 1 from public.foods f
        where f.id = v_food_id and f.archived_at is null
          and (f.source = 'global' or (f.source = 'user' and f.owner_user_id = p_user_id))
      ) then
        raise exception using errcode = 'P0002', message = 'food_not_found';
      end if;
    end loop;
    delete from public.nutrition_recipe_items where recipe_id = v_recipe.id;
    v_position := 0;
    for v_item in select value from jsonb_array_elements(p_items)
    loop
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, grams, position, note)
      values (
        v_recipe.id, (v_item->>'food_id')::uuid,
        greatest(0.001, coalesce((v_item->>'quantity')::numeric, 1)),
        case when nullif(v_item->>'grams', '') is null then null else greatest(0.01, (v_item->>'grams')::numeric) end,
        v_position, nullif(v_item->>'note', '')
      );
      v_position := v_position + 1;
    end loop;
  end if;

  return to_jsonb(v_recipe);
end;
$$;

--
-- Name: activities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    name text NOT NULL,
    category text NOT NULL,
    template_id text,
    icon text DEFAULT 'star'::text NOT NULL,
    color text DEFAULT 'emerald'::text NOT NULL,
    metric_kind text DEFAULT 'none'::text NOT NULL,
    metric_unit text,
    goal_value numeric,
    minimum_value numeric,
    schedule jsonb DEFAULT '{"kind": "unscheduled", "times": [], "period": null, "once_at": null, "weekdays": []}'::jsonb NOT NULL,
    reminder jsonb DEFAULT '{"enabled": false, "follow_up": false, "offset_min": 0}'::jsonb NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    archived_at timestamp with time zone,
    legacy_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT activities_category_check CHECK ((category = ANY (ARRAY['mente'::text, 'corpo'::text, 'vida'::text, 'outro'::text]))),
    CONSTRAINT activities_metric_kind_check CHECK ((metric_kind = ANY (ARRAY['none'::text, 'duration'::text, 'count'::text])))
);

--
-- Name: activity_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activity_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    activity_id uuid,
    activity_name_snapshot text NOT NULL,
    routine_id uuid,
    day_key date NOT NULL,
    completed_at timestamp with time zone DEFAULT now() NOT NULL,
    kind text DEFAULT 'full'::text NOT NULL,
    occurrence_key text,
    client_completion_id uuid,
    metrics jsonb DEFAULT '{}'::jsonb NOT NULL,
    note text,
    duration_min integer,
    value numeric,
    xp_awarded integer DEFAULT 0 NOT NULL,
    leaves_awarded integer DEFAULT 0 NOT NULL,
    source text DEFAULT 'quick'::text NOT NULL,
    legacy_history_id uuid,
    CONSTRAINT activity_logs_kind_check CHECK ((kind = ANY (ARRAY['full'::text, 'minimum'::text]))),
    CONSTRAINT activity_logs_source_check CHECK ((source = ANY (ARRAY['quick'::text, 'routine'::text, 'migrated'::text])))
);

--
-- Name: admin_test_code_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_test_code_executions (
    user_id uuid NOT NULL,
    execution_id uuid NOT NULL,
    code text NOT NULL,
    result jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: admin_test_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_test_state (
    user_id uuid NOT NULL,
    evolution_preview_enabled boolean DEFAULT false NOT NULL,
    evolution_claimed_levels integer[] DEFAULT '{}'::integer[] NOT NULL,
    mission_preview_id text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: app_ratings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_ratings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    estrelas integer NOT NULL,
    comentario text,
    criada_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizada_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT app_ratings_estrelas_check CHECK (((estrelas >= 1) AND (estrelas <= 5)))
);

--
-- Name: app_suggestions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_suggestions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    texto text NOT NULL,
    criada_em timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: auth_rate_limits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auth_rate_limits (
    bucket text NOT NULL,
    key_hash text NOT NULL,
    window_started_at timestamp with time zone DEFAULT now() NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    blocked_until timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT auth_rate_limits_attempts_check CHECK ((attempts >= 0))
);

--
-- Name: auth_token_revocations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auth_token_revocations (
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT auth_token_revocations_token_hash_check CHECK ((token_hash ~ '^[a-f0-9]{64}$'::text))
);

--
-- Name: daily_goal_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.daily_goal_claims (
    user_id uuid NOT NULL,
    day_key date NOT NULL,
    goal text NOT NULL,
    reward jsonb DEFAULT '{}'::jsonb NOT NULL,
    claimed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT daily_goal_claims_goal_check CHECK ((goal = ANY (ARRAY['rotina'::text, 'treino'::text, 'alimentacao'::text])))
);

--
-- Name: daily_harvest_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.daily_harvest_claims (
    user_id uuid NOT NULL,
    day_key date NOT NULL,
    leaves integer NOT NULL,
    golden integer DEFAULT 0 NOT NULL,
    jackpot boolean DEFAULT false NOT NULL,
    claimed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT daily_harvest_claims_golden_check CHECK ((golden >= 0)),
    CONSTRAINT daily_harvest_claims_leaves_check CHECK ((leaves >= 0))
);

--
-- Name: daily_reward_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.daily_reward_claims (
    user_id uuid NOT NULL,
    day_key date NOT NULL,
    unlocked_at timestamp with time zone DEFAULT now() NOT NULL,
    claimed_at timestamp with time zone,
    reward_type text,
    reward_payload jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: daily_workout_rewards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.daily_workout_rewards (
    user_id uuid NOT NULL,
    day_key date NOT NULL,
    xp_awarded integer NOT NULL,
    workout_history_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_at timestamp with time zone,
    CONSTRAINT daily_workout_rewards_xp_awarded_check CHECK (((xp_awarded >= 100) AND (xp_awarded <= 150)))
);

--
-- Name: email_verification_status; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_verification_status (
    user_id uuid NOT NULL,
    required boolean DEFAULT false NOT NULL,
    verified_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: exercises; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercises (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    nome text NOT NULL,
    nome_pt text,
    nivel integer NOT NULL,
    musculo_principal text NOT NULL,
    musculos_secundarios text[] DEFAULT '{}'::text[] NOT NULL,
    tempo_recomendado integer NOT NULL,
    prioridade text NOT NULL,
    modo text DEFAULT 'reps'::text NOT NULL,
    repeticoes_iniciante integer DEFAULT 12,
    repeticoes_intermediario integer DEFAULT 16,
    repeticoes_avancado integer DEFAULT 20,
    tempo_seg_iniciante integer DEFAULT 25,
    tempo_seg_intermediario integer DEFAULT 35,
    tempo_seg_avancado integer DEFAULT 45,
    descanso_seg_iniciante integer DEFAULT 40,
    descanso_seg_intermediario integer DEFAULT 25,
    descanso_seg_avancado integer DEFAULT 18,
    descricao text,
    media jsonb NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    equipamento text,
    grupos text[] DEFAULT '{abdomen}'::text[] NOT NULL,
    contraindicacoes text[] DEFAULT '{}'::text[] NOT NULL,
    laterality text DEFAULT 'none'::text NOT NULL,
    CONSTRAINT exercises_laterality_check CHECK ((laterality = ANY (ARRAY['none'::text, 'per_side'::text, 'alternating'::text]))),
    CONSTRAINT exercises_nivel_check CHECK (((nivel >= 1) AND (nivel <= 4)))
);

--
-- Name: follows; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.follows (
    follower_id uuid NOT NULL,
    followed_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT follows_check CHECK ((follower_id <> followed_id))
);

--
-- Name: food_favorites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.food_favorites (
    user_id uuid NOT NULL,
    food_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: food_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.food_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    food_id uuid,
    food_name_snapshot text NOT NULL,
    serving_description_snapshot text DEFAULT 'porção'::text NOT NULL,
    serving_grams_snapshot numeric(10,2),
    meal_type text NOT NULL,
    quantity numeric(10,3) DEFAULT 1 NOT NULL,
    grams numeric(10,2),
    calories numeric(10,2) DEFAULT 0 NOT NULL,
    protein_g numeric(10,2) DEFAULT 0 NOT NULL,
    carbs_g numeric(10,2) DEFAULT 0 NOT NULL,
    fat_g numeric(10,2) DEFAULT 0 NOT NULL,
    fiber_g numeric(10,2),
    eaten_at timestamp with time zone DEFAULT now() NOT NULL,
    day_key date NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT food_logs_macros_ck CHECK (((calories >= (0)::numeric) AND (protein_g >= (0)::numeric) AND (carbs_g >= (0)::numeric) AND (fat_g >= (0)::numeric))),
    CONSTRAINT food_logs_meal_type_check CHECK ((meal_type = ANY (ARRAY['breakfast'::text, 'lunch'::text, 'snack'::text, 'dinner'::text, 'supper'::text, 'other'::text]))),
    CONSTRAINT food_logs_qty_ck CHECK ((quantity > (0)::numeric))
);

--
-- Name: foods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.foods (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_user_id uuid,
    source text DEFAULT 'user'::text NOT NULL,
    name text NOT NULL,
    brand text,
    serving_description text DEFAULT 'porção'::text NOT NULL,
    serving_grams numeric(10,2),
    calories numeric(10,2) DEFAULT 0 NOT NULL,
    protein_g numeric(10,2) DEFAULT 0 NOT NULL,
    carbs_g numeric(10,2) DEFAULT 0 NOT NULL,
    fat_g numeric(10,2) DEFAULT 0 NOT NULL,
    fiber_g numeric(10,2),
    sodium_mg numeric(10,2),
    name_fold text DEFAULT ''::text NOT NULL,
    verified boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    emoji text,
    external_source text,
    external_id text,
    source_license text,
    source_url text,
    CONSTRAINT foods_nonneg_ck CHECK (((calories >= (0)::numeric) AND (protein_g >= (0)::numeric) AND (carbs_g >= (0)::numeric) AND (fat_g >= (0)::numeric) AND ((fiber_g IS NULL) OR (fiber_g >= (0)::numeric)) AND ((sodium_mg IS NULL) OR (sodium_mg >= (0)::numeric)) AND ((serving_grams IS NULL) OR (serving_grams > (0)::numeric)))),
    CONSTRAINT foods_source_check CHECK ((source = ANY (ARRAY['global'::text, 'user'::text]))),
    CONSTRAINT foods_source_owner_ck CHECK ((((source = 'global'::text) AND (owner_user_id IS NULL)) OR ((source = 'user'::text) AND (owner_user_id IS NOT NULL))))
);

--
-- Name: COLUMN foods.emoji; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.foods.emoji IS 'Emoji Unicode de apoio visual; name não inclui emoji.';

--
-- Name: gift_code_redemptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gift_code_redemptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    code text NOT NULL,
    redeemed_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: google_calendar_connections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.google_calendar_connections (
    user_id uuid NOT NULL,
    google_account_email text NOT NULL,
    encrypted_refresh_token text NOT NULL,
    selected_calendar_id text,
    selected_calendar_name text,
    next_sync_token text,
    sync_enabled boolean DEFAULT false NOT NULL,
    connected_at timestamp with time zone DEFAULT now() NOT NULL,
    last_synced_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    sync_activities boolean DEFAULT false NOT NULL,
    sync_routines boolean DEFAULT false NOT NULL,
    sync_workout boolean DEFAULT false NOT NULL,
    sync_reminders boolean DEFAULT false NOT NULL,
    reauthorization_required boolean DEFAULT false NOT NULL,
    google_account_sub text
);

--
-- Name: google_calendar_event_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.google_calendar_event_links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    source_type text NOT NULL,
    source_id text NOT NULL,
    calendar_id text NOT NULL,
    google_event_id text NOT NULL,
    google_etag text,
    deleted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    event_generation integer DEFAULT 0 NOT NULL,
    CONSTRAINT google_calendar_event_links_generation_check CHECK ((event_generation >= 0)),
    CONSTRAINT google_calendar_event_links_source_type_check CHECK ((source_type = ANY (ARRAY['activity'::text, 'routine'::text, 'workout'::text, 'reminder'::text])))
);

--
-- Name: google_calendar_imports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.google_calendar_imports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    calendar_id text NOT NULL,
    google_event_id text NOT NULL,
    title text NOT NULL,
    description text,
    starts_at timestamp with time zone,
    ends_at timestamp with time zone,
    all_day_date date,
    recurrence jsonb DEFAULT '[]'::jsonb NOT NULL,
    status text DEFAULT 'suggested'::text NOT NULL,
    converted_type text,
    converted_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT google_calendar_imports_converted_type_check CHECK (((converted_type IS NULL) OR (converted_type = ANY (ARRAY['activity'::text, 'routine'::text, 'reminder'::text])))),
    CONSTRAINT google_calendar_imports_status_check CHECK ((status = ANY (ARRAY['suggested'::text, 'converting'::text, 'cancelled'::text, 'dismissed'::text, 'converted'::text])))
);

--
-- Name: google_calendar_oauth_states; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.google_calendar_oauth_states (
    state_hash text NOT NULL,
    user_id uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: health_ping; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.health_ping (
    id integer DEFAULT 1 NOT NULL,
    CONSTRAINT health_ping_id_check CHECK ((id = 1))
);

--
-- Name: launch_conversions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.launch_conversions (
    user_id uuid NOT NULL,
    frozen_before integer NOT NULL,
    folgas_after integer NOT NULL,
    refund_leaves integer NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    applied_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: leaderboard_podium_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.leaderboard_podium_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    week_key text NOT NULL,
    metric text NOT NULL,
    "position" integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT leaderboard_podium_history_metric_check CHECK ((metric = ANY (ARRAY['xp'::text, 'moedas'::text]))),
    CONSTRAINT leaderboard_podium_history_position_check CHECK ((("position" >= 1) AND ("position" <= 3)))
);

--
-- Name: leaderboard_week_payouts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.leaderboard_week_payouts (
    week_key text NOT NULL,
    paid_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: level_pass_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.level_pass_orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    provider text DEFAULT 'unconfigured'::text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    idempotency_key text NOT NULL,
    amount_cents integer,
    currency text DEFAULT 'BRL'::text,
    provider_ref text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    criada_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizada_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT level_pass_orders_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'paid'::text, 'failed'::text, 'canceled'::text, 'refunded'::text])))
);

--
-- Name: TABLE level_pass_orders; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.level_pass_orders IS 'Ledger de pedidos do Level Pass. Entitlement só após provider/webhook confirmado.';

--
-- Name: level_reward_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.level_reward_claims (
    user_id uuid NOT NULL,
    level integer NOT NULL,
    track_version integer NOT NULL,
    reward_snapshot jsonb NOT NULL,
    claimed_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT level_reward_claims_level_check CHECK (((level >= 1) AND (level <= 250))),
    CONSTRAINT level_reward_claims_track_version_check CHECK ((track_version > 0))
);

--
-- Name: mission_gift_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mission_gift_claims (
    user_id uuid NOT NULL,
    day_key date NOT NULL,
    quest_id text NOT NULL,
    tier text NOT NULL,
    rewards jsonb NOT NULL,
    claimed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT mission_gift_claims_tier_check CHECK ((tier = ANY (ARRAY['comum'::text, 'epico'::text, 'lendario'::text])))
);

--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    tipo text NOT NULL,
    titulo text NOT NULL,
    corpo text,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    lida_em timestamp with time zone,
    criada_em timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: nutrition_daily_meal_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nutrition_daily_meal_claims (
    user_id uuid NOT NULL,
    day_key date NOT NULL,
    claimed_at timestamp with time zone DEFAULT now() NOT NULL,
    leaves_awarded integer DEFAULT 0 NOT NULL,
    slots_snapshot jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    reward_payload jsonb,
    CONSTRAINT nutrition_daily_meal_claims_leaves_awarded_nonneg CHECK ((leaves_awarded >= 0))
);

--
-- Name: COLUMN nutrition_daily_meal_claims.reward_payload; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.nutrition_daily_meal_claims.reward_payload IS 'Authoritative gift payload (same schema as daily_reward_claims.reward_payload).';

--
-- Name: nutrition_daily_meal_states; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nutrition_daily_meal_states (
    user_id uuid NOT NULL,
    day_key date NOT NULL,
    meal_type text NOT NULL,
    status text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT nutrition_daily_meal_states_status_check CHECK ((status = 'skipped'::text))
);

--
-- Name: nutrition_log_batch_idempotency; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nutrition_log_batch_idempotency (
    user_id uuid NOT NULL,
    idempotency_key text NOT NULL,
    request_hash text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    response jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT nutrition_log_batch_idempotency_idempotency_key_check CHECK (((char_length(idempotency_key) >= 1) AND (char_length(idempotency_key) <= 80))),
    CONSTRAINT nutrition_log_batch_idempotency_request_hash_check CHECK ((char_length(request_hash) = 64)),
    CONSTRAINT nutrition_log_batch_idempotency_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'completed'::text, 'failed'::text])))
);

--
-- Name: nutrition_recipe_favorites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nutrition_recipe_favorites (
    user_id uuid NOT NULL,
    recipe_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: nutrition_recipe_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nutrition_recipe_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    recipe_id uuid NOT NULL,
    food_id uuid NOT NULL,
    quantity numeric(10,3) DEFAULT 1 NOT NULL,
    grams numeric(10,2),
    "position" integer DEFAULT 0 NOT NULL,
    note text,
    CONSTRAINT nutrition_recipe_items_grams_check CHECK (((grams IS NULL) OR (grams > (0)::numeric))),
    CONSTRAINT nutrition_recipe_items_quantity_check CHECK ((quantity > (0)::numeric))
);

--
-- Name: nutrition_recipes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nutrition_recipes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_user_id uuid,
    source text DEFAULT 'user'::text NOT NULL,
    name text NOT NULL,
    description text,
    servings numeric(8,2) DEFAULT 1 NOT NULL,
    prep_minutes integer,
    difficulty text DEFAULT 'easy'::text NOT NULL,
    meal_types text[] DEFAULT '{}'::text[] NOT NULL,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    instructions jsonb DEFAULT '[]'::jsonb NOT NULL,
    verified boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT nutrition_recipes_difficulty_check CHECK ((difficulty = ANY (ARRAY['easy'::text, 'medium'::text, 'hard'::text]))),
    CONSTRAINT nutrition_recipes_instructions_array_ck CHECK ((jsonb_typeof(instructions) = 'array'::text)),
    CONSTRAINT nutrition_recipes_prep_minutes_check CHECK (((prep_minutes IS NULL) OR (prep_minutes >= 0))),
    CONSTRAINT nutrition_recipes_servings_check CHECK ((servings > (0)::numeric)),
    CONSTRAINT nutrition_recipes_source_check CHECK ((source = ANY (ARRAY['global'::text, 'user'::text]))),
    CONSTRAINT nutrition_recipes_source_owner_ck CHECK ((((source = 'global'::text) AND (owner_user_id IS NULL)) OR ((source = 'user'::text) AND (owner_user_id IS NOT NULL))))
);

--
-- Name: plant_account_care_days; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_account_care_days (
    user_id uuid NOT NULL,
    day_key date NOT NULL,
    care_plant_id uuid NOT NULL,
    goal_ml integer NOT NULL,
    water_ml integer DEFAULT 0 NOT NULL,
    care_completed boolean DEFAULT false NOT NULL,
    growth_increment_awarded boolean DEFAULT false NOT NULL,
    bonus_resolved boolean DEFAULT false NOT NULL,
    CONSTRAINT plant_account_care_days_goal_ml_check CHECK (((goal_ml >= 250) AND (goal_ml <= 10000))),
    CONSTRAINT plant_account_care_days_water_ml_check CHECK ((water_ml >= 0))
);

--
-- Name: plant_boost_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_boost_executions (
    user_id uuid NOT NULL,
    idempotency_key uuid NOT NULL,
    user_plant_id uuid NOT NULL,
    action text NOT NULL,
    day_key date NOT NULL,
    duration_seconds integer NOT NULL,
    result_snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plant_boost_executions_action_check CHECK ((action = ANY (ARRAY['free'::text, 'rewarded'::text, 'butterfly'::text]))),
    CONSTRAINT plant_boost_executions_duration_seconds_check CHECK ((duration_seconds > 0))
);

--
-- Name: plant_boost_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_boost_state (
    user_id uuid NOT NULL,
    user_plant_id uuid NOT NULL,
    day_key date NOT NULL,
    free_used boolean DEFAULT false NOT NULL,
    rewarded_ads_used smallint DEFAULT 0 NOT NULL,
    boost_until timestamp with time zone,
    last_source text,
    butterfly_next_check_at timestamp with time zone,
    butterfly_available boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    boost_multiplier smallint DEFAULT 3 NOT NULL,
    CONSTRAINT plant_boost_state_boost_multiplier_check CHECK (((boost_multiplier >= 1) AND (boost_multiplier <= 3))),
    CONSTRAINT plant_boost_state_last_source_check CHECK (((last_source = ANY (ARRAY['free'::text, 'rewarded'::text, 'butterfly'::text])) OR (last_source IS NULL))),
    CONSTRAINT plant_boost_state_rewarded_ads_used_check CHECK (((rewarded_ads_used >= 0) AND (rewarded_ads_used <= 3)))
);

--
-- Name: plant_collection_catalog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_collection_catalog (
    item_id text NOT NULL,
    category text NOT NULL,
    name text NOT NULL,
    description text NOT NULL,
    rarity text NOT NULL,
    price integer NOT NULL,
    colors jsonb NOT NULL,
    leaves_per_day numeric,
    enabled boolean DEFAULT true NOT NULL,
    CONSTRAINT plant_collection_catalog_category_check CHECK ((category = ANY (ARRAY['species'::text, 'tree'::text, 'ground'::text, 'leaves'::text, 'theme'::text]))),
    CONSTRAINT plant_collection_catalog_check CHECK ((((category = 'species'::text) AND ((leaves_per_day >= (100)::numeric) AND (leaves_per_day <= (400)::numeric))) OR ((category <> 'species'::text) AND (leaves_per_day IS NULL)))),
    CONSTRAINT plant_collection_catalog_price_check CHECK ((price >= 0)),
    CONSTRAINT plant_collection_catalog_rarity_check CHECK ((rarity = ANY (ARRAY['comum'::text, 'raro'::text, 'epico'::text, 'lendario'::text, 'mitico'::text, 'secreto'::text])))
);

--
-- Name: plant_collection_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_collection_config (
    id boolean DEFAULT true NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    version integer DEFAULT 2 NOT NULL,
    bonus_chances jsonb DEFAULT '{"care": 1000, "mega": 3500, "daily": 1000, "level": 1000, "growth": 2000, "nutrition": 1000}'::jsonb NOT NULL,
    CONSTRAINT plant_collection_config_id_check CHECK (id)
);

--
-- Name: plant_collection_operations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_collection_operations (
    user_id uuid NOT NULL,
    idempotency_key uuid NOT NULL,
    input jsonb NOT NULL,
    receipt jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: plant_collection_reservations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_collection_reservations (
    user_id uuid NOT NULL,
    item_id text NOT NULL,
    gift_id uuid NOT NULL
);

--
-- Name: plant_collection_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_collection_state (
    user_id uuid NOT NULL,
    active_revision bigint DEFAULT 0 NOT NULL,
    CONSTRAINT plant_collection_state_active_revision_check CHECK ((active_revision >= 0))
);

--
-- Name: plant_daily_progress; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_daily_progress (
    user_plant_id uuid NOT NULL,
    day_key date NOT NULL,
    water_ml integer DEFAULT 0 NOT NULL,
    growth_awarded boolean DEFAULT false NOT NULL,
    growth_awarded_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plant_daily_progress_water_ml_check CHECK ((water_ml >= 0))
);

--
-- Name: plant_gift_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_gift_config (
    source_kind text NOT NULL,
    chance_basis_points integer NOT NULL,
    min_leaves integer NOT NULL,
    max_leaves integer NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plant_gift_config_chance_basis_points_check CHECK (((chance_basis_points >= 0) AND (chance_basis_points <= 10000))),
    CONSTRAINT plant_gift_config_check CHECK (((max_leaves >= min_leaves) AND (max_leaves <= 1000))),
    CONSTRAINT plant_gift_config_min_leaves_check CHECK (((min_leaves >= 1) AND (min_leaves <= 1000))),
    CONSTRAINT plant_gift_config_source_kind_check CHECK ((source_kind = 'watering'::text))
);

--
-- Name: plant_gifts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_gifts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    user_plant_id uuid NOT NULL,
    source_kind text NOT NULL,
    gift_kind text NOT NULL,
    source_key text NOT NULL,
    growth_reward_day integer,
    reward_payload jsonb NOT NULL,
    create_idempotency_key uuid NOT NULL,
    create_receipt jsonb DEFAULT '{}'::jsonb NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    claim_idempotency_key uuid,
    claim_receipt jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    claimed_at timestamp with time zone,
    payload_version integer DEFAULT 1 NOT NULL,
    ground_slot smallint,
    ground_layout_version integer DEFAULT 1 NOT NULL,
    CONSTRAINT plant_gifts_check CHECK ((((source_kind = 'growth'::text) AND (growth_reward_day IS NOT NULL) AND (gift_kind = ANY (ARRAY['evolution'::text, 'mega'::text]))) OR ((source_kind = 'watering'::text) AND (growth_reward_day IS NULL) AND (gift_kind = 'watering'::text)))),
    CONSTRAINT plant_gifts_check1 CHECK ((((status = 'pending'::text) AND (claimed_at IS NULL) AND (claim_receipt IS NULL)) OR ((status = 'claimed'::text) AND (claimed_at IS NOT NULL) AND (claim_receipt IS NOT NULL)))),
    CONSTRAINT plant_gifts_gift_kind_check CHECK ((gift_kind = ANY (ARRAY['evolution'::text, 'watering'::text, 'mega'::text]))),
    CONSTRAINT plant_gifts_ground_slot_check CHECK (((ground_slot >= 0) AND (ground_slot <= 5))),
    CONSTRAINT plant_gifts_reward_payload_check CHECK ((jsonb_typeof(reward_payload) = 'object'::text)),
    CONSTRAINT plant_gifts_source_kind_check CHECK ((source_kind = ANY (ARRAY['growth'::text, 'watering'::text]))),
    CONSTRAINT plant_gifts_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'claimed'::text])))
);

--
-- Name: TABLE plant_gifts; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.plant_gifts IS 'Persistent MyPlant reward entitlements. Wallet credit happens exactly once when a pending gift is claimed.';

--
-- Name: COLUMN plant_gifts.reward_payload; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.plant_gifts.reward_payload IS 'Server-authored leaf amounts held as an entitlement until claim; never supplied by the client.';

--
-- Name: plant_growth_reward_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_growth_reward_claims (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    user_plant_id uuid NOT NULL,
    reward_day integer NOT NULL,
    idempotency_key uuid NOT NULL,
    reward_snapshot jsonb NOT NULL,
    claimed_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: plant_growth_rewards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_growth_rewards (
    reward_day integer NOT NULL,
    leaves integer DEFAULT 0 NOT NULL,
    golden_leaves integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plant_growth_rewards_check CHECK (((leaves > 0) OR (golden_leaves > 0))),
    CONSTRAINT plant_growth_rewards_golden_leaves_check CHECK ((golden_leaves >= 0)),
    CONSTRAINT plant_growth_rewards_leaves_check CHECK ((leaves >= 0)),
    CONSTRAINT plant_growth_rewards_reward_day_check CHECK (((reward_day >= 1) AND (reward_day <= 30)))
);

--
-- Name: plant_passive_claim_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_passive_claim_executions (
    user_id uuid NOT NULL,
    idempotency_key uuid NOT NULL,
    user_plant_id uuid NOT NULL,
    leaves_awarded integer NOT NULL,
    result_snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
    claimed_at timestamp with time zone DEFAULT now() NOT NULL,
    golden_leaves_awarded integer DEFAULT 0 NOT NULL,
    CONSTRAINT plant_passive_claim_executions_golden_leaves_awarded_check CHECK ((golden_leaves_awarded >= 0)),
    CONSTRAINT plant_passive_claim_executions_leaves_awarded_check CHECK ((leaves_awarded >= 0))
);

--
-- Name: plant_passive_harvest_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_passive_harvest_executions (
    user_id uuid NOT NULL,
    idempotency_key uuid NOT NULL,
    user_plant_id uuid NOT NULL,
    leaf_ids uuid[] NOT NULL,
    leaves_awarded integer NOT NULL,
    golden_leaves_awarded integer NOT NULL,
    result_snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
    harvested_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plant_passive_harvest_executions_golden_leaves_awarded_check CHECK ((golden_leaves_awarded >= 0)),
    CONSTRAINT plant_passive_harvest_executions_leaf_ids_check CHECK (((cardinality(leaf_ids) >= 1) AND (cardinality(leaf_ids) <= 100))),
    CONSTRAINT plant_passive_harvest_executions_leaves_awarded_check CHECK ((leaves_awarded >= 0))
);

--
-- Name: plant_passive_wallet; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_passive_wallet (
    user_plant_id uuid NOT NULL,
    accrued_leaves numeric(12,6) DEFAULT 0 NOT NULL,
    last_generation_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    accrued_golden_leaves integer DEFAULT 0 NOT NULL,
    CONSTRAINT plant_passive_wallet_accrued_golden_leaves_check CHECK ((accrued_golden_leaves >= 0)),
    CONSTRAINT plant_passive_wallet_accrued_leaves_check CHECK ((accrued_leaves >= (0)::numeric))
);

--
-- Name: plant_pending_leaves; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_pending_leaves (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    user_plant_id uuid NOT NULL,
    tone text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plant_pending_leaves_tone_check CHECK ((tone = ANY (ARRAY['common'::text, 'golden'::text])))
);

--
-- Name: plant_phrase_slot_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_phrase_slot_prices (
    slot smallint NOT NULL,
    currency text NOT NULL,
    amount integer NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plant_phrase_slot_prices_amount_check CHECK ((amount > 0)),
    CONSTRAINT plant_phrase_slot_prices_currency_check CHECK ((currency = ANY (ARRAY['leaves'::text, 'golden_leaves'::text]))),
    CONSTRAINT plant_phrase_slot_prices_slot_check CHECK (((slot >= 6) AND (slot <= 15)))
);

--
-- Name: plant_phrase_slot_purchases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_phrase_slot_purchases (
    user_id uuid NOT NULL,
    idempotency_key uuid NOT NULL,
    slot smallint NOT NULL,
    currency text NOT NULL,
    amount integer NOT NULL,
    result_snapshot jsonb NOT NULL,
    purchased_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plant_phrase_slot_purchases_amount_check CHECK ((amount > 0)),
    CONSTRAINT plant_phrase_slot_purchases_currency_check CHECK ((currency = ANY (ARRAY['leaves'::text, 'golden_leaves'::text]))),
    CONSTRAINT plant_phrase_slot_purchases_slot_check CHECK (((slot >= 6) AND (slot <= 15)))
);

--
-- Name: plant_pots; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_pots (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    asset_key text NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: plant_species; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_species (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    asset_key text NOT NULL,
    passive_leaves_per_day numeric(10,6) DEFAULT 100 NOT NULL,
    passive_cap_leaves integer DEFAULT 100 NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plant_species_passive_cap_leaves_check CHECK ((passive_cap_leaves > 0)),
    CONSTRAINT plant_species_passive_leaves_per_day_check CHECK ((passive_leaves_per_day >= (0)::numeric))
);

--
-- Name: plant_species_reward_tracks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_species_reward_tracks (
    species_id uuid NOT NULL,
    track_version integer NOT NULL,
    reward_day integer NOT NULL,
    leaves integer NOT NULL,
    golden_leaves integer NOT NULL,
    CONSTRAINT plant_species_reward_tracks_golden_leaves_check CHECK ((golden_leaves >= 0)),
    CONSTRAINT plant_species_reward_tracks_leaves_check CHECK ((leaves >= 0))
);

--
-- Name: plant_water_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plant_water_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    user_plant_id uuid NOT NULL,
    day_key date NOT NULL,
    amount_ml integer NOT NULL,
    idempotency_key uuid NOT NULL,
    growth_advanced boolean DEFAULT false NOT NULL,
    watered_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plant_water_logs_amount_ml_check CHECK ((amount_ml = ANY (ARRAY[150, 200, 250, 300, 350, 500])))
);

--
-- Name: profile_likes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profile_likes (
    liker_id uuid NOT NULL,
    liked_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_likes_check CHECK ((liker_id <> liked_id))
);

--
-- Name: profile_views; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profile_views (
    viewer_id uuid NOT NULL,
    viewed_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profile_views_check CHECK ((viewer_id <> viewed_id))
);

--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    password_hash text,
    nome text NOT NULL,
    idade integer,
    peso_kg numeric,
    altura_cm numeric,
    imc numeric,
    nivel text DEFAULT 'iniciante'::text NOT NULL,
    objetivo text DEFAULT 'definicao'::text NOT NULL,
    gamificacao jsonb DEFAULT '{"nivel_xp": 0, "conquistas": [], "streak_atual": 0, "streak_maior": 0, "total_minutos": 0}'::jsonb NOT NULL,
    cosmeticos jsonb DEFAULT '{"moedas": 0, "som_equipado": "som_classico", "desbloqueados": ["avatar_inicial", "borda_basica", "som_classico", "efeito_padrao", "fundo_padrao"], "borda_equipada": "borda_basica", "fundo_equipado": "fundo_padrao", "avatar_equipado": "avatar_inicial", "efeito_equipado": "efeito_padrao", "titulo_equipado": null, "moedas_xp_blocos": 0, "codigos_resgatados": []}'::jsonb NOT NULL,
    loja_diaria jsonb DEFAULT '{"slots": [], "data_reset": ""}'::jsonb NOT NULL,
    simulacao_definicao jsonb DEFAULT '{"gordura_meta_pct": 12}'::jsonb NOT NULL,
    preferencias jsonb DEFAULT '{"sfx_volume": 0.7, "modo_padrao": "tempo", "ciclo_treinos": ["A", "B", "C"], "arma_preferida": null, "som_habilitado": true, "tutorial_visto": false, "exercicios_fixos": [], "preset_favorito_id": null, "reps_series_padrao": 3, "descanso_padrao_seg": 30, "reps_repeticoes_padrao": 12, "ocultar_aviso_xp_diario": false, "ciclos_completados_rodada": {}, "exercicios_nao_recomendar": []}'::jsonb NOT NULL,
    dados_salvos jsonb DEFAULT '{"esquemas_reps": {}, "treinos_salvos": [], "treino_personalizado": [], "exercicios_desbloqueados": []}'::jsonb NOT NULL,
    xp_diario jsonb DEFAULT '{"data_reset": "", "ganho_hoje": 0}'::jsonb NOT NULL,
    inventario jsonb DEFAULT '{"itens": []}'::jsonb NOT NULL,
    onboarding_completed boolean DEFAULT false NOT NULL,
    terms_accepted_at timestamp with time zone,
    muscle_map_reset_at timestamp with time zone,
    is_guest boolean DEFAULT false NOT NULL,
    is_demo_npc boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    avatar_url text,
    nome_trocas integer DEFAULT 0 NOT NULL,
    perfil_treino jsonb,
    plano_treino jsonb,
    descricao text,
    tag text,
    role text DEFAULT 'user'::text NOT NULL,
    banimento jsonb,
    gems integer DEFAULT 0 NOT NULL,
    ab_training_profile_v2 jsonb,
    has_level_pass boolean DEFAULT false NOT NULL,
    level_pass_legacy_through integer DEFAULT 0,
    gift_xp_pity_streak smallint DEFAULT 0 NOT NULL,
    saved_workout_slots smallint DEFAULT 1 NOT NULL,
    CONSTRAINT profiles_gift_xp_pity_streak_check CHECK (((gift_xp_pity_streak >= 0) AND (gift_xp_pity_streak <= 4))),
    CONSTRAINT profiles_nivel_check CHECK ((nivel = ANY (ARRAY['iniciante'::text, 'intermediario'::text, 'avancado'::text]))),
    CONSTRAINT profiles_objetivo_check CHECK ((objetivo = ANY (ARRAY['definicao'::text, 'resistencia'::text, 'forca'::text, 'manutencao'::text]))),
    CONSTRAINT profiles_saved_workout_slots_check CHECK (((saved_workout_slots >= 1) AND (saved_workout_slots <= 3)))
);

--
-- Name: COLUMN profiles.has_level_pass; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.profiles.has_level_pass IS 'Entitlement server-side do Level Pass. Nunca confiar em flag do client.';

--
-- Name: COLUMN profiles.level_pass_legacy_through; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.profiles.level_pass_legacy_through IS 'Congela o nível do usuário no primeiro contato com lanes V2. Premium ≤ este valor permanece claimável sem pass (montante free). Null = ainda não migrado.';

--
-- Name: COLUMN profiles.gift_xp_pity_streak; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.profiles.gift_xp_pity_streak IS 'Consecutive XP outcomes from RNG gifts (0..4). At 4, next RNG gift must be non-XP.';

--
-- Name: push_delivery_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_delivery_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    subscription_id uuid NOT NULL,
    occurrence_key text NOT NULL,
    status text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    criada_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizada_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT push_delivery_log_attempts_check CHECK ((attempts >= 0)),
    CONSTRAINT push_delivery_log_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'failed'::text])))
);

--
-- Name: push_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    endpoint text NOT NULL,
    p256dh text NOT NULL,
    auth text NOT NULL,
    time_zone text DEFAULT 'America/Sao_Paulo'::text NOT NULL,
    criada_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizada_em timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: quest_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.quest_assignments (
    user_id uuid NOT NULL,
    period_key text NOT NULL,
    scope text NOT NULL,
    quest_ids text[] NOT NULL,
    goal_overrides jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT quest_assignments_scope_check CHECK ((scope = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text])))
);

--
-- Name: quest_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.quest_claims (
    user_id uuid NOT NULL,
    quest_id text NOT NULL,
    period_key text NOT NULL,
    xp_awarded integer DEFAULT 0 NOT NULL,
    claimed_at timestamp with time zone DEFAULT now() NOT NULL,
    rewarded_at timestamp with time zone
);

--
-- Name: reward_code_redemptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reward_code_redemptions (
    user_id uuid NOT NULL,
    code text NOT NULL,
    redeemed_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: reward_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reward_codes (
    code text NOT NULL,
    leaves integer DEFAULT 0 NOT NULL,
    golden integer DEFAULT 0 NOT NULL,
    xp integer DEFAULT 0 NOT NULL,
    frozen integer DEFAULT 0 NOT NULL,
    cosmetic_id text,
    max_uses integer,
    uses integer DEFAULT 0 NOT NULL,
    expires_at timestamp with time zone,
    active boolean DEFAULT true NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT reward_codes_code_check CHECK ((code ~ '^[a-z0-9]{3,32}$'::text)),
    CONSTRAINT reward_codes_frozen_check CHECK ((frozen >= 0)),
    CONSTRAINT reward_codes_golden_check CHECK ((golden >= 0)),
    CONSTRAINT reward_codes_leaves_check CHECK ((leaves >= 0)),
    CONSTRAINT reward_codes_max_uses_check CHECK (((max_uses IS NULL) OR (max_uses > 0))),
    CONSTRAINT reward_codes_xp_check CHECK ((xp >= 0))
);

--
-- Name: routine_block_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.routine_block_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    block_id uuid NOT NULL,
    day_key date NOT NULL,
    status text NOT NULL,
    completed_at timestamp with time zone DEFAULT now() NOT NULL,
    on_time boolean DEFAULT false NOT NULL,
    xp_awarded integer DEFAULT 0 NOT NULL,
    last_op_id uuid NOT NULL,
    CONSTRAINT routine_block_logs_status_check CHECK ((status = ANY (ARRAY['done'::text, 'skipped'::text, 'undone'::text]))),
    CONSTRAINT routine_block_logs_xp_awarded_check CHECK ((xp_awarded >= 0))
);

--
-- Name: routine_blocks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.routine_blocks (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    title text NOT NULL,
    icon text DEFAULT 'circle-check'::text NOT NULL,
    tone text DEFAULT 'rotina'::text NOT NULL,
    kind text DEFAULT 'task'::text NOT NULL,
    start_time text,
    duration_min integer DEFAULT 30 NOT NULL,
    weekdays smallint[] DEFAULT '{}'::smallint[] NOT NULL,
    once_date date,
    reminder jsonb DEFAULT '{"at_end": false, "enabled": true, "follow_up": false, "offset_min": 0}'::jsonb NOT NULL,
    steps jsonb DEFAULT '[]'::jsonb NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    legacy_ref text,
    archived_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    plan_ref text,
    CONSTRAINT routine_blocks_check CHECK (((once_date IS NOT NULL) OR (cardinality(weekdays) > 0))),
    CONSTRAINT routine_blocks_duration_min_check CHECK (((duration_min >= 5) AND (duration_min <= 720))),
    CONSTRAINT routine_blocks_kind_check CHECK ((kind = ANY (ARRAY['task'::text, 'notice'::text]))),
    CONSTRAINT routine_blocks_plan_ref_check CHECK (((plan_ref IS NULL) OR (plan_ref ~ '^[a-z]+(:[a-z_]+)?$'::text))),
    CONSTRAINT routine_blocks_start_time_check CHECK (((start_time IS NULL) OR (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'::text))),
    CONSTRAINT routine_blocks_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 48)))
);

--
-- Name: routine_day_bonuses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.routine_day_bonuses (
    user_id uuid NOT NULL,
    day_key date NOT NULL,
    xp integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: routine_imports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.routine_imports (
    user_id uuid NOT NULL,
    blocks_created integer DEFAULT 0 NOT NULL,
    imported_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: routine_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.routine_items (
    routine_id uuid NOT NULL,
    activity_id uuid NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    scheduled_time text,
    reminder_enabled boolean DEFAULT false NOT NULL,
    CONSTRAINT routine_items_scheduled_time_format CHECK (((scheduled_time IS NULL) OR (scheduled_time ~ '^([01]\d|2[0-3]):[0-5]\d$'::text)))
);

--
-- Name: routines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.routines (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    name text NOT NULL,
    icon text DEFAULT 'calendar'::text NOT NULL,
    color text DEFAULT 'emerald'::text NOT NULL,
    schedule jsonb DEFAULT '{"kind": "unscheduled", "times": [], "period": null, "once_at": null, "weekdays": []}'::jsonb NOT NULL,
    reminder jsonb DEFAULT '{"enabled": false, "follow_up": false, "offset_min": 0}'::jsonb NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    archived_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: saved_workout_slot_purchases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_workout_slot_purchases (
    user_id uuid NOT NULL,
    idempotency_key uuid NOT NULL,
    slot smallint NOT NULL,
    currency text NOT NULL,
    amount integer NOT NULL,
    result_snapshot jsonb NOT NULL,
    purchased_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT saved_workout_slot_purchases_amount_check CHECK ((amount = 1000)),
    CONSTRAINT saved_workout_slot_purchases_currency_check CHECK ((currency = 'golden_leaves'::text)),
    CONSTRAINT saved_workout_slot_purchases_slot_check CHECK (((slot >= 2) AND (slot <= 3)))
);

--
-- Name: support_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.support_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    kind text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    texto text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone,
    CONSTRAINT support_messages_kind_check CHECK ((kind = ANY (ARRAY['bug'::text, 'suggestion'::text, 'feedback'::text]))),
    CONSTRAINT support_messages_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'resolved'::text, 'archived'::text]))),
    CONSTRAINT support_messages_texto_ck CHECK ((char_length(TRIM(BOTH FROM texto)) > 0))
);

--
-- Name: user_plant_pots; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_plant_pots (
    user_id uuid NOT NULL,
    pot_id uuid NOT NULL,
    equipped boolean DEFAULT false NOT NULL,
    unlocked_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: user_plant_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_plant_settings (
    user_id uuid NOT NULL,
    daily_water_goal_ml integer DEFAULT 2000 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    reminders_enabled boolean DEFAULT false NOT NULL,
    reminder_start time without time zone DEFAULT '08:00:00'::time without time zone NOT NULL,
    reminder_end time without time zone DEFAULT '20:00:00'::time without time zone NOT NULL,
    reminder_interval_minutes integer DEFAULT 180 NOT NULL,
    cup_size_ml integer DEFAULT 250 NOT NULL,
    water_goal_mode text DEFAULT 'standard'::text NOT NULL,
    tree_skin_id text DEFAULT 'myplant_tree_classic'::text NOT NULL,
    ground_skin_id text DEFAULT 'myplant_ground_meadow'::text NOT NULL,
    leaf_skin_id text DEFAULT 'myplant_leaves_verdant'::text NOT NULL,
    custom_phrases jsonb DEFAULT '[]'::jsonb NOT NULL,
    custom_phrase_capacity smallint DEFAULT 5 NOT NULL,
    theme_id text DEFAULT 'default'::text NOT NULL,
    CONSTRAINT user_plant_settings_cup_size_check CHECK ((cup_size_ml = ANY (ARRAY[150, 200, 250, 300, 350, 500]))),
    CONSTRAINT user_plant_settings_custom_phrase_capacity_check CHECK (((custom_phrase_capacity >= 5) AND (custom_phrase_capacity <= 15))),
    CONSTRAINT user_plant_settings_custom_phrases_capacity_check CHECK (
CASE
    WHEN (jsonb_typeof(custom_phrases) = 'array'::text) THEN (jsonb_array_length(custom_phrases) <= custom_phrase_capacity)
    ELSE false
END),
    CONSTRAINT user_plant_settings_daily_water_goal_ml_check CHECK (((daily_water_goal_ml >= 250) AND (daily_water_goal_ml <= 10000))),
    CONSTRAINT user_plant_settings_ground_skin_length_check CHECK (((char_length(ground_skin_id) >= 1) AND (char_length(ground_skin_id) <= 64))),
    CONSTRAINT user_plant_settings_leaf_skin_length_check CHECK (((char_length(leaf_skin_id) >= 1) AND (char_length(leaf_skin_id) <= 64))),
    CONSTRAINT user_plant_settings_reminder_interval_check CHECK ((reminder_interval_minutes = ANY (ARRAY[60, 120, 180, 240]))),
    CONSTRAINT user_plant_settings_tree_skin_length_check CHECK (((char_length(tree_skin_id) >= 1) AND (char_length(tree_skin_id) <= 64))),
    CONSTRAINT user_plant_settings_water_goal_mode_check CHECK ((water_goal_mode = ANY (ARRAY['standard'::text, 'custom'::text, 'recommended'::text])))
);

--
-- Name: user_plants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_plants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    species_id uuid NOT NULL,
    growth_day integer DEFAULT 0 NOT NULL,
    total_water_ml bigint DEFAULT 0 NOT NULL,
    equipped boolean DEFAULT false NOT NULL,
    planted_at timestamp with time zone DEFAULT now() NOT NULL,
    last_watered_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    display_name text DEFAULT 'Broto Evolyn'::text NOT NULL,
    active_seconds_total numeric DEFAULT 0 NOT NULL,
    active_since timestamp with time zone,
    reward_track_version integer DEFAULT 1 NOT NULL,
    CONSTRAINT user_plants_active_clock_check CHECK ((equipped = (active_since IS NOT NULL))),
    CONSTRAINT user_plants_active_seconds_total_check CHECK ((active_seconds_total >= (0)::numeric)),
    CONSTRAINT user_plants_display_name_check CHECK (((char_length(TRIM(BOTH FROM display_name)) >= 2) AND (char_length(TRIM(BOTH FROM display_name)) <= 24))),
    CONSTRAINT user_plants_growth_day_check CHECK (((growth_day >= 0) AND (growth_day <= 30))),
    CONSTRAINT user_plants_total_water_ml_check CHECK ((total_water_ml >= 0))
);

--
-- Name: user_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    reporter_id uuid NOT NULL,
    reported_id uuid NOT NULL,
    motivo text NOT NULL,
    descricao text,
    status text DEFAULT 'pendente'::text NOT NULL,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    revisado_por uuid,
    revisado_em timestamp with time zone,
    CONSTRAINT user_reports_check CHECK ((reporter_id <> reported_id))
);

--
-- Name: weight_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.weight_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    weight_kg numeric(6,2) NOT NULL,
    day_key date NOT NULL,
    recorded_at timestamp with time zone DEFAULT now() NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT weight_logs_range_ck CHECK (((weight_kg > (20)::numeric) AND (weight_kg < (400)::numeric)))
);

--
-- Name: workout_completion_feedback; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workout_completion_feedback (
    workout_history_id uuid NOT NULL,
    usuario_id uuid NOT NULL,
    effort text,
    pain_reported boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT workout_completion_feedback_effort_check CHECK ((effort = ANY (ARRAY['easy'::text, 'adequate'::text, 'difficult'::text])))
);

--
-- Name: workout_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workout_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    usuario_id uuid NOT NULL,
    treino_nome text NOT NULL,
    treino_tipo text,
    exercicios jsonb DEFAULT '[]'::jsonb NOT NULL,
    duracao_total_segundos integer DEFAULT 0 NOT NULL,
    musculos_estimulados text[] DEFAULT '{}'::text[] NOT NULL,
    xp_ganho integer DEFAULT 0 NOT NULL,
    concluido_em timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    plano_dia_indice integer,
    atividade jsonb,
    completion_id uuid,
    reward_finalized_at timestamp with time zone,
    progression_applied_at timestamp with time zone DEFAULT now(),
    progression_round_completed boolean DEFAULT false NOT NULL
);

--
-- Name: workout_presets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workout_presets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nome text NOT NULL,
    nivel text NOT NULL,
    objetivo text NOT NULL,
    ciclo_id text NOT NULL,
    descricao text NOT NULL,
    recomendado boolean DEFAULT true NOT NULL,
    exercicios jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: active_days active_days_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.active_days
    ADD CONSTRAINT active_days_pkey PRIMARY KEY (user_id, day_key);

--
-- Name: activities activities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_pkey PRIMARY KEY (id);

--
-- Name: activity_logs activity_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_pkey PRIMARY KEY (id);

--
-- Name: admin_test_code_executions admin_test_code_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_test_code_executions
    ADD CONSTRAINT admin_test_code_executions_pkey PRIMARY KEY (user_id, execution_id);

--
-- Name: admin_test_state admin_test_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_test_state
    ADD CONSTRAINT admin_test_state_pkey PRIMARY KEY (user_id);

--
-- Name: app_ratings app_ratings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_ratings
    ADD CONSTRAINT app_ratings_pkey PRIMARY KEY (id);

--
-- Name: app_suggestions app_suggestions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_suggestions
    ADD CONSTRAINT app_suggestions_pkey PRIMARY KEY (id);

--
-- Name: auth_rate_limits auth_rate_limits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_rate_limits
    ADD CONSTRAINT auth_rate_limits_pkey PRIMARY KEY (bucket, key_hash);

--
-- Name: auth_token_revocations auth_token_revocations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_token_revocations
    ADD CONSTRAINT auth_token_revocations_pkey PRIMARY KEY (token_hash);

--
-- Name: daily_goal_claims daily_goal_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_goal_claims
    ADD CONSTRAINT daily_goal_claims_pkey PRIMARY KEY (user_id, day_key, goal);

--
-- Name: daily_harvest_claims daily_harvest_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_harvest_claims
    ADD CONSTRAINT daily_harvest_claims_pkey PRIMARY KEY (user_id, day_key);

--
-- Name: daily_reward_claims daily_reward_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_reward_claims
    ADD CONSTRAINT daily_reward_claims_pkey PRIMARY KEY (user_id, day_key);

--
-- Name: daily_workout_rewards daily_workout_rewards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_workout_rewards
    ADD CONSTRAINT daily_workout_rewards_pkey PRIMARY KEY (user_id, day_key);

--
-- Name: email_verification_status email_verification_status_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_verification_status
    ADD CONSTRAINT email_verification_status_pkey PRIMARY KEY (user_id);

--
-- Name: exercises exercises_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_pkey PRIMARY KEY (id);

--
-- Name: exercises exercises_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_slug_key UNIQUE (slug);

--
-- Name: follows follows_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follows
    ADD CONSTRAINT follows_pkey PRIMARY KEY (follower_id, followed_id);

--
-- Name: food_favorites food_favorites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.food_favorites
    ADD CONSTRAINT food_favorites_pkey PRIMARY KEY (user_id, food_id);

--
-- Name: food_logs food_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.food_logs
    ADD CONSTRAINT food_logs_pkey PRIMARY KEY (id);

--
-- Name: foods foods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foods
    ADD CONSTRAINT foods_pkey PRIMARY KEY (id);

--
-- Name: gift_code_redemptions gift_code_redemptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gift_code_redemptions
    ADD CONSTRAINT gift_code_redemptions_pkey PRIMARY KEY (id);

--
-- Name: gift_code_redemptions gift_code_redemptions_user_id_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gift_code_redemptions
    ADD CONSTRAINT gift_code_redemptions_user_id_code_key UNIQUE (user_id, code);

--
-- Name: google_calendar_connections google_calendar_connections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_connections
    ADD CONSTRAINT google_calendar_connections_pkey PRIMARY KEY (user_id);

--
-- Name: google_calendar_event_links google_calendar_event_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_event_links
    ADD CONSTRAINT google_calendar_event_links_pkey PRIMARY KEY (id);

--
-- Name: google_calendar_event_links google_calendar_event_links_user_id_calendar_id_google_even_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_event_links
    ADD CONSTRAINT google_calendar_event_links_user_id_calendar_id_google_even_key UNIQUE (user_id, calendar_id, google_event_id);

--
-- Name: google_calendar_event_links google_calendar_event_links_user_id_source_type_source_id_c_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_event_links
    ADD CONSTRAINT google_calendar_event_links_user_id_source_type_source_id_c_key UNIQUE (user_id, source_type, source_id, calendar_id);

--
-- Name: google_calendar_imports google_calendar_imports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_imports
    ADD CONSTRAINT google_calendar_imports_pkey PRIMARY KEY (id);

--
-- Name: google_calendar_imports google_calendar_imports_user_id_calendar_id_google_event_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_imports
    ADD CONSTRAINT google_calendar_imports_user_id_calendar_id_google_event_id_key UNIQUE (user_id, calendar_id, google_event_id);

--
-- Name: google_calendar_oauth_states google_calendar_oauth_states_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_oauth_states
    ADD CONSTRAINT google_calendar_oauth_states_pkey PRIMARY KEY (state_hash);

--
-- Name: health_ping health_ping_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.health_ping
    ADD CONSTRAINT health_ping_pkey PRIMARY KEY (id);

--
-- Name: launch_conversions launch_conversions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.launch_conversions
    ADD CONSTRAINT launch_conversions_pkey PRIMARY KEY (user_id);

--
-- Name: leaderboard_podium_history leaderboard_podium_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leaderboard_podium_history
    ADD CONSTRAINT leaderboard_podium_history_pkey PRIMARY KEY (id);

--
-- Name: leaderboard_podium_history leaderboard_podium_history_week_key_metric_position_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leaderboard_podium_history
    ADD CONSTRAINT leaderboard_podium_history_week_key_metric_position_key UNIQUE (week_key, metric, "position");

--
-- Name: leaderboard_week_payouts leaderboard_week_payouts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leaderboard_week_payouts
    ADD CONSTRAINT leaderboard_week_payouts_pkey PRIMARY KEY (week_key);

--
-- Name: level_pass_orders level_pass_orders_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.level_pass_orders
    ADD CONSTRAINT level_pass_orders_idempotency_key_key UNIQUE (idempotency_key);

--
-- Name: level_pass_orders level_pass_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.level_pass_orders
    ADD CONSTRAINT level_pass_orders_pkey PRIMARY KEY (id);

--
-- Name: level_reward_claims level_reward_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.level_reward_claims
    ADD CONSTRAINT level_reward_claims_pkey PRIMARY KEY (user_id, level, track_version);

--
-- Name: mission_gift_claims mission_gift_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mission_gift_claims
    ADD CONSTRAINT mission_gift_claims_pkey PRIMARY KEY (user_id, day_key, quest_id);

--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

--
-- Name: nutrition_daily_meal_claims nutrition_daily_meal_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_daily_meal_claims
    ADD CONSTRAINT nutrition_daily_meal_claims_pkey PRIMARY KEY (user_id, day_key);

--
-- Name: nutrition_daily_meal_states nutrition_daily_meal_states_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_daily_meal_states
    ADD CONSTRAINT nutrition_daily_meal_states_pkey PRIMARY KEY (user_id, day_key, meal_type);

--
-- Name: nutrition_log_batch_idempotency nutrition_log_batch_idempotency_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_log_batch_idempotency
    ADD CONSTRAINT nutrition_log_batch_idempotency_pkey PRIMARY KEY (user_id, idempotency_key);

--
-- Name: nutrition_profiles nutrition_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_profiles
    ADD CONSTRAINT nutrition_profiles_pkey PRIMARY KEY (user_id);

--
-- Name: nutrition_recipe_favorites nutrition_recipe_favorites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_recipe_favorites
    ADD CONSTRAINT nutrition_recipe_favorites_pkey PRIMARY KEY (user_id, recipe_id);

--
-- Name: nutrition_recipe_items nutrition_recipe_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_recipe_items
    ADD CONSTRAINT nutrition_recipe_items_pkey PRIMARY KEY (id);

--
-- Name: nutrition_recipe_items nutrition_recipe_items_recipe_id_position_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_recipe_items
    ADD CONSTRAINT nutrition_recipe_items_recipe_id_position_key UNIQUE (recipe_id, "position");

--
-- Name: nutrition_recipes nutrition_recipes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_recipes
    ADD CONSTRAINT nutrition_recipes_pkey PRIMARY KEY (id);

--
-- Name: plant_account_care_days plant_account_care_days_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_account_care_days
    ADD CONSTRAINT plant_account_care_days_pkey PRIMARY KEY (user_id, day_key);

--
-- Name: plant_boost_executions plant_boost_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_boost_executions
    ADD CONSTRAINT plant_boost_executions_pkey PRIMARY KEY (user_id, idempotency_key);

--
-- Name: plant_boost_state plant_boost_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_boost_state
    ADD CONSTRAINT plant_boost_state_pkey PRIMARY KEY (user_id);

--
-- Name: plant_boost_state plant_boost_state_user_plant_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_boost_state
    ADD CONSTRAINT plant_boost_state_user_plant_id_key UNIQUE (user_plant_id);

--
-- Name: plant_collection_catalog plant_collection_catalog_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_catalog
    ADD CONSTRAINT plant_collection_catalog_pkey PRIMARY KEY (item_id);

--
-- Name: plant_collection_config plant_collection_config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_config
    ADD CONSTRAINT plant_collection_config_pkey PRIMARY KEY (id);

--
-- Name: plant_collection_operations plant_collection_operations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_operations
    ADD CONSTRAINT plant_collection_operations_pkey PRIMARY KEY (user_id, idempotency_key);

--
-- Name: plant_collection_reservations plant_collection_reservations_gift_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_reservations
    ADD CONSTRAINT plant_collection_reservations_gift_id_key UNIQUE (gift_id);

--
-- Name: plant_collection_reservations plant_collection_reservations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_reservations
    ADD CONSTRAINT plant_collection_reservations_pkey PRIMARY KEY (user_id, item_id);

--
-- Name: plant_collection_state plant_collection_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_state
    ADD CONSTRAINT plant_collection_state_pkey PRIMARY KEY (user_id);

--
-- Name: plant_daily_progress plant_daily_progress_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_daily_progress
    ADD CONSTRAINT plant_daily_progress_pkey PRIMARY KEY (user_plant_id, day_key);

--
-- Name: plant_gift_config plant_gift_config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_gift_config
    ADD CONSTRAINT plant_gift_config_pkey PRIMARY KEY (source_kind);

--
-- Name: plant_gifts plant_gifts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_gifts
    ADD CONSTRAINT plant_gifts_pkey PRIMARY KEY (id);

--
-- Name: plant_gifts plant_gifts_user_id_create_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_gifts
    ADD CONSTRAINT plant_gifts_user_id_create_idempotency_key_key UNIQUE (user_id, create_idempotency_key);

--
-- Name: plant_gifts plant_gifts_user_plant_id_source_kind_source_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_gifts
    ADD CONSTRAINT plant_gifts_user_plant_id_source_kind_source_key_key UNIQUE (user_plant_id, source_kind, source_key);

--
-- Name: plant_growth_reward_claims plant_growth_reward_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_growth_reward_claims
    ADD CONSTRAINT plant_growth_reward_claims_pkey PRIMARY KEY (id);

--
-- Name: plant_growth_reward_claims plant_growth_reward_claims_user_id_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_growth_reward_claims
    ADD CONSTRAINT plant_growth_reward_claims_user_id_idempotency_key_key UNIQUE (user_id, idempotency_key);

--
-- Name: plant_growth_reward_claims plant_growth_reward_claims_user_plant_id_reward_day_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_growth_reward_claims
    ADD CONSTRAINT plant_growth_reward_claims_user_plant_id_reward_day_key UNIQUE (user_plant_id, reward_day);

--
-- Name: plant_growth_rewards plant_growth_rewards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_growth_rewards
    ADD CONSTRAINT plant_growth_rewards_pkey PRIMARY KEY (reward_day);

--
-- Name: plant_passive_claim_executions plant_passive_claim_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_passive_claim_executions
    ADD CONSTRAINT plant_passive_claim_executions_pkey PRIMARY KEY (user_id, idempotency_key);

--
-- Name: plant_passive_harvest_executions plant_passive_harvest_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_passive_harvest_executions
    ADD CONSTRAINT plant_passive_harvest_executions_pkey PRIMARY KEY (user_id, idempotency_key);

--
-- Name: plant_passive_wallet plant_passive_wallet_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_passive_wallet
    ADD CONSTRAINT plant_passive_wallet_pkey PRIMARY KEY (user_plant_id);

--
-- Name: plant_pending_leaves plant_pending_leaves_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_pending_leaves
    ADD CONSTRAINT plant_pending_leaves_pkey PRIMARY KEY (id);

--
-- Name: plant_phrase_slot_prices plant_phrase_slot_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_phrase_slot_prices
    ADD CONSTRAINT plant_phrase_slot_prices_pkey PRIMARY KEY (slot);

--
-- Name: plant_phrase_slot_purchases plant_phrase_slot_purchases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_phrase_slot_purchases
    ADD CONSTRAINT plant_phrase_slot_purchases_pkey PRIMARY KEY (user_id, idempotency_key);

--
-- Name: plant_phrase_slot_purchases plant_phrase_slot_purchases_user_id_slot_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_phrase_slot_purchases
    ADD CONSTRAINT plant_phrase_slot_purchases_user_id_slot_key UNIQUE (user_id, slot);

--
-- Name: plant_pots plant_pots_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_pots
    ADD CONSTRAINT plant_pots_pkey PRIMARY KEY (id);

--
-- Name: plant_pots plant_pots_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_pots
    ADD CONSTRAINT plant_pots_slug_key UNIQUE (slug);

--
-- Name: plant_species plant_species_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_species
    ADD CONSTRAINT plant_species_pkey PRIMARY KEY (id);

--
-- Name: plant_species_reward_tracks plant_species_reward_tracks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_species_reward_tracks
    ADD CONSTRAINT plant_species_reward_tracks_pkey PRIMARY KEY (species_id, track_version, reward_day);

--
-- Name: plant_species plant_species_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_species
    ADD CONSTRAINT plant_species_slug_key UNIQUE (slug);

--
-- Name: plant_water_logs plant_water_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_water_logs
    ADD CONSTRAINT plant_water_logs_pkey PRIMARY KEY (id);

--
-- Name: plant_water_logs plant_water_logs_user_id_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_water_logs
    ADD CONSTRAINT plant_water_logs_user_id_idempotency_key_key UNIQUE (user_id, idempotency_key);

--
-- Name: profile_likes profile_likes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_likes
    ADD CONSTRAINT profile_likes_pkey PRIMARY KEY (liker_id, liked_id);

--
-- Name: profile_views profile_views_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_views
    ADD CONSTRAINT profile_views_pkey PRIMARY KEY (viewer_id, viewed_id);

--
-- Name: profiles profiles_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_email_key UNIQUE (email);

--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);

--
-- Name: push_delivery_log push_delivery_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_delivery_log
    ADD CONSTRAINT push_delivery_log_pkey PRIMARY KEY (id);

--
-- Name: push_delivery_log push_delivery_log_subscription_id_occurrence_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_delivery_log
    ADD CONSTRAINT push_delivery_log_subscription_id_occurrence_key_key UNIQUE (subscription_id, occurrence_key);

--
-- Name: push_subscriptions push_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_pkey PRIMARY KEY (id);

--
-- Name: quest_assignments quest_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quest_assignments
    ADD CONSTRAINT quest_assignments_pkey PRIMARY KEY (user_id, period_key);

--
-- Name: quest_claims quest_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quest_claims
    ADD CONSTRAINT quest_claims_pkey PRIMARY KEY (user_id, quest_id, period_key);

--
-- Name: reward_code_redemptions reward_code_redemptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reward_code_redemptions
    ADD CONSTRAINT reward_code_redemptions_pkey PRIMARY KEY (user_id, code);

--
-- Name: reward_codes reward_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reward_codes
    ADD CONSTRAINT reward_codes_pkey PRIMARY KEY (code);

--
-- Name: routine_block_logs routine_block_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_block_logs
    ADD CONSTRAINT routine_block_logs_pkey PRIMARY KEY (id);

--
-- Name: routine_block_logs routine_block_logs_user_id_block_id_day_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_block_logs
    ADD CONSTRAINT routine_block_logs_user_id_block_id_day_key_key UNIQUE (user_id, block_id, day_key);

--
-- Name: routine_blocks routine_blocks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_blocks
    ADD CONSTRAINT routine_blocks_pkey PRIMARY KEY (id);

--
-- Name: routine_day_bonuses routine_day_bonuses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_day_bonuses
    ADD CONSTRAINT routine_day_bonuses_pkey PRIMARY KEY (user_id, day_key);

--
-- Name: routine_imports routine_imports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_imports
    ADD CONSTRAINT routine_imports_pkey PRIMARY KEY (user_id);

--
-- Name: routine_items routine_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_items
    ADD CONSTRAINT routine_items_pkey PRIMARY KEY (routine_id, activity_id);

--
-- Name: routines routines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routines
    ADD CONSTRAINT routines_pkey PRIMARY KEY (id);

--
-- Name: saved_workout_slot_purchases saved_workout_slot_purchases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_workout_slot_purchases
    ADD CONSTRAINT saved_workout_slot_purchases_pkey PRIMARY KEY (user_id, idempotency_key);

--
-- Name: saved_workout_slot_purchases saved_workout_slot_purchases_user_id_slot_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_workout_slot_purchases
    ADD CONSTRAINT saved_workout_slot_purchases_user_id_slot_key UNIQUE (user_id, slot);

--
-- Name: support_messages support_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_messages
    ADD CONSTRAINT support_messages_pkey PRIMARY KEY (id);

--
-- Name: user_plant_pots user_plant_pots_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_plant_pots
    ADD CONSTRAINT user_plant_pots_pkey PRIMARY KEY (user_id, pot_id);

--
-- Name: user_plant_settings user_plant_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_plant_settings
    ADD CONSTRAINT user_plant_settings_pkey PRIMARY KEY (user_id);

--
-- Name: user_plants user_plants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_plants
    ADD CONSTRAINT user_plants_pkey PRIMARY KEY (id);

--
-- Name: user_plants user_plants_user_species_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_plants
    ADD CONSTRAINT user_plants_user_species_unique UNIQUE (user_id, species_id);

--
-- Name: user_reports user_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_reports
    ADD CONSTRAINT user_reports_pkey PRIMARY KEY (id);

--
-- Name: weight_logs weight_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weight_logs
    ADD CONSTRAINT weight_logs_pkey PRIMARY KEY (id);

--
-- Name: workout_completion_feedback workout_completion_feedback_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_completion_feedback
    ADD CONSTRAINT workout_completion_feedback_pkey PRIMARY KEY (workout_history_id);

--
-- Name: workout_history workout_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_history
    ADD CONSTRAINT workout_history_pkey PRIMARY KEY (id);

--
-- Name: workout_presets workout_presets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_presets
    ADD CONSTRAINT workout_presets_pkey PRIMARY KEY (id);

--
-- Name: activity_logs_activity_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX activity_logs_activity_id_idx ON public.activity_logs USING btree (activity_id) WHERE (activity_id IS NOT NULL);

--
-- Name: activity_logs_routine_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX activity_logs_routine_id_idx ON public.activity_logs USING btree (routine_id) WHERE (routine_id IS NOT NULL);

--
-- Name: activity_logs_user_routine_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX activity_logs_user_routine_day_idx ON public.activity_logs USING btree (user_id, routine_id, day_key) WHERE (routine_id IS NOT NULL);

--
-- Name: app_ratings_user_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX app_ratings_user_key ON public.app_ratings USING btree (user_id);

--
-- Name: app_suggestions_criada_em_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX app_suggestions_criada_em_idx ON public.app_suggestions USING btree (criada_em DESC);

--
-- Name: app_suggestions_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX app_suggestions_user_id_idx ON public.app_suggestions USING btree (user_id);

--
-- Name: auth_rate_limits_updated_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX auth_rate_limits_updated_at_idx ON public.auth_rate_limits USING btree (updated_at);

--
-- Name: auth_token_revocations_expiry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX auth_token_revocations_expiry_idx ON public.auth_token_revocations USING btree (expires_at);

--
-- Name: daily_reward_claims_user_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX daily_reward_claims_user_day_idx ON public.daily_reward_claims USING btree (user_id, day_key DESC);

--
-- Name: daily_workout_rewards_user_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX daily_workout_rewards_user_day_idx ON public.daily_workout_rewards USING btree (user_id, day_key DESC);

--
-- Name: exercises_muscle_nivel; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX exercises_muscle_nivel ON public.exercises USING btree (musculo_principal, nivel);

--
-- Name: exercises_prioridade; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX exercises_prioridade ON public.exercises USING btree (prioridade);

--
-- Name: food_favorites_food_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX food_favorites_food_id_idx ON public.food_favorites USING btree (food_id);

--
-- Name: food_favorites_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX food_favorites_user_idx ON public.food_favorites USING btree (user_id, created_at DESC);

--
-- Name: food_logs_food_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX food_logs_food_id_idx ON public.food_logs USING btree (food_id);

--
-- Name: food_logs_user_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX food_logs_user_day_idx ON public.food_logs USING btree (user_id, day_key DESC, eaten_at);

--
-- Name: food_logs_user_meal_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX food_logs_user_meal_day_idx ON public.food_logs USING btree (user_id, day_key, meal_type);

--
-- Name: foods_external_source_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX foods_external_source_id_idx ON public.foods USING btree (external_source, external_id) WHERE ((external_source IS NOT NULL) AND (external_id IS NOT NULL));

--
-- Name: foods_global_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX foods_global_name_idx ON public.foods USING btree (name_fold) WHERE ((source = 'global'::text) AND (archived_at IS NULL));

--
-- Name: foods_owner_archived_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX foods_owner_archived_idx ON public.foods USING btree (owner_user_id, archived_at);

--
-- Name: foods_user_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX foods_user_name_idx ON public.foods USING btree (owner_user_id, name_fold) WHERE ((source = 'user'::text) AND (archived_at IS NULL));

--
-- Name: google_calendar_event_links_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX google_calendar_event_links_user_idx ON public.google_calendar_event_links USING btree (user_id, updated_at DESC);

--
-- Name: google_calendar_imports_user_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX google_calendar_imports_user_status_idx ON public.google_calendar_imports USING btree (user_id, status, starts_at);

--
-- Name: google_calendar_oauth_states_expires_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX google_calendar_oauth_states_expires_idx ON public.google_calendar_oauth_states USING btree (expires_at);

--
-- Name: google_calendar_oauth_states_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX google_calendar_oauth_states_user_idx ON public.google_calendar_oauth_states USING btree (user_id);

--
-- Name: idx_active_days_user_day; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_active_days_user_day ON public.active_days USING btree (user_id, day_key DESC);

--
-- Name: idx_activities_user_archived; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activities_user_archived ON public.activities USING btree (user_id, archived_at);

--
-- Name: idx_activities_user_legacy; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_activities_user_legacy ON public.activities USING btree (user_id, legacy_id) WHERE (legacy_id IS NOT NULL);

--
-- Name: idx_activity_logs_client_completion; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_activity_logs_client_completion ON public.activity_logs USING btree (user_id, client_completion_id) WHERE (client_completion_id IS NOT NULL);

--
-- Name: idx_activity_logs_user_activity_day; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activity_logs_user_activity_day ON public.activity_logs USING btree (user_id, activity_id, day_key);

--
-- Name: idx_activity_logs_user_day; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activity_logs_user_day ON public.activity_logs USING btree (user_id, day_key DESC);

--
-- Name: idx_exercises_equipamento; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exercises_equipamento ON public.exercises USING btree (equipamento) WHERE (equipamento IS NOT NULL);

--
-- Name: idx_follows_followed; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_follows_followed ON public.follows USING btree (followed_id);

--
-- Name: idx_level_pass_orders_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_level_pass_orders_user ON public.level_pass_orders USING btree (user_id, criada_em DESC);

--
-- Name: idx_notifications_user_recent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_user_recent ON public.notifications USING btree (user_id, criada_em DESC);

--
-- Name: idx_podium_history_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_podium_history_user ON public.leaderboard_podium_history USING btree (user_id);

--
-- Name: idx_profile_likes_liked; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_profile_likes_liked ON public.profile_likes USING btree (liked_id);

--
-- Name: idx_profile_views_viewed; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_profile_views_viewed ON public.profile_views USING btree (viewed_id);

--
-- Name: idx_push_delivery_log_updated; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_push_delivery_log_updated ON public.push_delivery_log USING btree (atualizada_em DESC);

--
-- Name: idx_push_subscriptions_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_push_subscriptions_user ON public.push_subscriptions USING btree (user_id);

--
-- Name: idx_routine_block_logs_user_day; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_routine_block_logs_user_day ON public.routine_block_logs USING btree (user_id, day_key DESC);

--
-- Name: idx_routine_blocks_user_legacy; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_routine_blocks_user_legacy ON public.routine_blocks USING btree (user_id, legacy_ref) WHERE (legacy_ref IS NOT NULL);

--
-- Name: idx_routine_blocks_user_legacy_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_routine_blocks_user_legacy_ref ON public.routine_blocks USING btree (user_id, legacy_ref);

--
-- Name: idx_routine_blocks_user_live; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_routine_blocks_user_live ON public.routine_blocks USING btree (user_id) WHERE (archived_at IS NULL);

--
-- Name: idx_routine_blocks_user_plan; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_routine_blocks_user_plan ON public.routine_blocks USING btree (user_id, plan_ref) WHERE ((plan_ref IS NOT NULL) AND (archived_at IS NULL));

--
-- Name: idx_routines_user_archived; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_routines_user_archived ON public.routines USING btree (user_id, archived_at);

--
-- Name: idx_user_reports_reported; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_reports_reported ON public.user_reports USING btree (reported_id);

--
-- Name: idx_user_reports_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_reports_status ON public.user_reports USING btree (status, criado_em DESC);

--
-- Name: level_reward_claims_user_version_level_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX level_reward_claims_user_version_level_idx ON public.level_reward_claims USING btree (user_id, track_version, level);

--
-- Name: nutrition_daily_meal_claims_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_daily_meal_claims_day_idx ON public.nutrition_daily_meal_claims USING btree (day_key DESC);

--
-- Name: nutrition_daily_meal_states_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_daily_meal_states_day_idx ON public.nutrition_daily_meal_states USING btree (day_key DESC);

--
-- Name: nutrition_log_batch_idempotency_updated_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_log_batch_idempotency_updated_idx ON public.nutrition_log_batch_idempotency USING btree (updated_at);

--
-- Name: nutrition_recipe_favorites_recipe_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_recipe_favorites_recipe_id_idx ON public.nutrition_recipe_favorites USING btree (recipe_id);

--
-- Name: nutrition_recipe_favorites_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_recipe_favorites_user_idx ON public.nutrition_recipe_favorites USING btree (user_id, created_at DESC);

--
-- Name: nutrition_recipe_items_food_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_recipe_items_food_idx ON public.nutrition_recipe_items USING btree (food_id);

--
-- Name: nutrition_recipe_items_recipe_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_recipe_items_recipe_idx ON public.nutrition_recipe_items USING btree (recipe_id, "position");

--
-- Name: nutrition_recipes_global_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_recipes_global_name_idx ON public.nutrition_recipes USING btree (name) WHERE ((source = 'global'::text) AND (archived_at IS NULL));

--
-- Name: nutrition_recipes_meal_types_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_recipes_meal_types_gin ON public.nutrition_recipes USING gin (meal_types);

--
-- Name: nutrition_recipes_owner_archived_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_recipes_owner_archived_idx ON public.nutrition_recipes USING btree (owner_user_id, archived_at);

--
-- Name: nutrition_recipes_tags_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nutrition_recipes_tags_gin ON public.nutrition_recipes USING gin (tags);

--
-- Name: plant_account_care_plant_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plant_account_care_plant_idx ON public.plant_account_care_days USING btree (care_plant_id, day_key);

--
-- Name: plant_boost_state_next_check_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plant_boost_state_next_check_idx ON public.plant_boost_state USING btree (butterfly_next_check_at) WHERE (butterfly_available = false);

--
-- Name: plant_collection_reservation_gift_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plant_collection_reservation_gift_idx ON public.plant_collection_reservations USING btree (gift_id);

--
-- Name: plant_gifts_claim_idempotency_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX plant_gifts_claim_idempotency_idx ON public.plant_gifts USING btree (user_id, claim_idempotency_key) WHERE (claim_idempotency_key IS NOT NULL);

--
-- Name: plant_gifts_pending_slot_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX plant_gifts_pending_slot_idx ON public.plant_gifts USING btree (user_plant_id, ground_slot) WHERE ((status = 'pending'::text) AND (ground_slot IS NOT NULL));

--
-- Name: plant_gifts_pending_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plant_gifts_pending_user_idx ON public.plant_gifts USING btree (user_plant_id, created_at) WHERE (status = 'pending'::text);

--
-- Name: plant_growth_reward_claims_reward_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plant_growth_reward_claims_reward_day_idx ON public.plant_growth_reward_claims USING btree (reward_day);

--
-- Name: plant_growth_reward_claims_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plant_growth_reward_claims_user_idx ON public.plant_growth_reward_claims USING btree (user_id, claimed_at DESC);

--
-- Name: plant_passive_claim_plant_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plant_passive_claim_plant_idx ON public.plant_passive_claim_executions USING btree (user_plant_id);

--
-- Name: plant_pending_leaves_owner_plant_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plant_pending_leaves_owner_plant_idx ON public.plant_pending_leaves USING btree (user_id, user_plant_id, created_at, id);

--
-- Name: plant_pending_leaves_plant_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plant_pending_leaves_plant_created_idx ON public.plant_pending_leaves USING btree (user_plant_id, created_at, id);

--
-- Name: plant_water_logs_plant_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plant_water_logs_plant_day_idx ON public.plant_water_logs USING btree (user_plant_id, day_key DESC);

--
-- Name: profiles_moedas; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX profiles_moedas ON public.profiles USING btree (((cosmeticos ->> 'moedas'::text)) DESC);

--
-- Name: profiles_streak; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX profiles_streak ON public.profiles USING btree (((gamificacao ->> 'streak_atual'::text)) DESC);

--
-- Name: profiles_tag_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX profiles_tag_key ON public.profiles USING btree (tag);

--
-- Name: profiles_xp; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX profiles_xp ON public.profiles USING btree (((gamificacao ->> 'nivel_xp'::text)) DESC);

--
-- Name: push_subscriptions_endpoint_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX push_subscriptions_endpoint_uidx ON public.push_subscriptions USING btree (endpoint);

--
-- Name: INDEX push_subscriptions_endpoint_uidx; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON INDEX public.push_subscriptions_endpoint_uidx IS 'Endpoint físico pertence a no máximo uma conta (anti cross-account).';

--
-- Name: quest_assignments_user_scope_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX quest_assignments_user_scope_idx ON public.quest_assignments USING btree (user_id, scope);

--
-- Name: routine_items_activity_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX routine_items_activity_id_idx ON public.routine_items USING btree (activity_id);

--
-- Name: support_messages_kind_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX support_messages_kind_created_idx ON public.support_messages USING btree (kind, created_at DESC);

--
-- Name: support_messages_status_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX support_messages_status_created_idx ON public.support_messages USING btree (status, created_at DESC);

--
-- Name: support_messages_user_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX support_messages_user_created_idx ON public.support_messages USING btree (user_id, created_at DESC);

--
-- Name: user_plant_pots_one_equipped_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX user_plant_pots_one_equipped_idx ON public.user_plant_pots USING btree (user_id) WHERE equipped;

--
-- Name: user_plant_pots_pot_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_plant_pots_pot_idx ON public.user_plant_pots USING btree (pot_id);

--
-- Name: user_plants_one_equipped_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX user_plants_one_equipped_idx ON public.user_plants USING btree (user_id) WHERE equipped;

--
-- Name: user_plants_species_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_plants_species_idx ON public.user_plants USING btree (species_id);

--
-- Name: user_plants_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_plants_user_idx ON public.user_plants USING btree (user_id, created_at DESC);

--
-- Name: user_reports_reporter_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_reports_reporter_id_idx ON public.user_reports USING btree (reporter_id);

--
-- Name: user_reports_revisado_por_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_reports_revisado_por_idx ON public.user_reports USING btree (revisado_por);

--
-- Name: weight_logs_user_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX weight_logs_user_day_idx ON public.weight_logs USING btree (user_id, day_key DESC);

--
-- Name: weight_logs_user_day_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX weight_logs_user_day_uidx ON public.weight_logs USING btree (user_id, day_key);

--
-- Name: workout_history_atividade_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workout_history_atividade_idx ON public.workout_history USING btree (((atividade IS NOT NULL))) WHERE (atividade IS NOT NULL);

--
-- Name: workout_history_user_completion_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX workout_history_user_completion_uidx ON public.workout_history USING btree (usuario_id, completion_id) WHERE (completion_id IS NOT NULL);

--
-- Name: workout_history_user_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workout_history_user_date ON public.workout_history USING btree (usuario_id, concluido_em DESC);

--
-- Name: workout_presets_lookup; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workout_presets_lookup ON public.workout_presets USING btree (nivel, objetivo, ciclo_id);

--
-- Name: activities activities_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER activities_updated_at BEFORE UPDATE ON public.activities FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: profiles enforce_saved_workout_slot_capacity; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER enforce_saved_workout_slot_capacity BEFORE INSERT OR UPDATE OF dados_salvos, saved_workout_slots ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.enforce_saved_workout_slot_capacity();

--
-- Name: exercises exercises_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER exercises_updated_at BEFORE UPDATE ON public.exercises FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: food_logs food_logs_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER food_logs_updated_at BEFORE UPDATE ON public.food_logs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: foods foods_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER foods_updated_at BEFORE UPDATE ON public.foods FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: nutrition_profiles nutrition_profiles_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER nutrition_profiles_updated_at BEFORE UPDATE ON public.nutrition_profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: nutrition_recipes nutrition_recipes_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER nutrition_recipes_updated_at BEFORE UPDATE ON public.nutrition_recipes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: plant_gifts plant_gift_collection_bonus; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER plant_gift_collection_bonus AFTER INSERT ON public.plant_gifts FOR EACH ROW EXECUTE FUNCTION public.garden_prepare_gift_bonus();

--
-- Name: plant_gifts plant_gift_ground_slot; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER plant_gift_ground_slot BEFORE INSERT ON public.plant_gifts FOR EACH ROW EXECUTE FUNCTION public.garden_assign_gift_slot();

--
-- Name: profiles profiles_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: routines routines_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER routines_updated_at BEFORE UPDATE ON public.routines FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: support_messages support_messages_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER support_messages_updated_at BEFORE UPDATE ON public.support_messages FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: workout_history workout_history_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER workout_history_updated_at BEFORE UPDATE ON public.workout_history FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: workout_presets workout_presets_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER workout_presets_updated_at BEFORE UPDATE ON public.workout_presets FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

--
-- Name: active_days active_days_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.active_days
    ADD CONSTRAINT active_days_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: activities activities_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: activity_logs activity_logs_activity_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_activity_id_fkey FOREIGN KEY (activity_id) REFERENCES public.activities(id) ON DELETE SET NULL;

--
-- Name: activity_logs activity_logs_routine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_routine_id_fkey FOREIGN KEY (routine_id) REFERENCES public.routines(id) ON DELETE SET NULL;

--
-- Name: activity_logs activity_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: admin_test_code_executions admin_test_code_executions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_test_code_executions
    ADD CONSTRAINT admin_test_code_executions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: admin_test_state admin_test_state_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_test_state
    ADD CONSTRAINT admin_test_state_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: app_ratings app_ratings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_ratings
    ADD CONSTRAINT app_ratings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: app_suggestions app_suggestions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_suggestions
    ADD CONSTRAINT app_suggestions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: daily_goal_claims daily_goal_claims_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_goal_claims
    ADD CONSTRAINT daily_goal_claims_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: daily_harvest_claims daily_harvest_claims_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_harvest_claims
    ADD CONSTRAINT daily_harvest_claims_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: daily_reward_claims daily_reward_claims_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_reward_claims
    ADD CONSTRAINT daily_reward_claims_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: daily_workout_rewards daily_workout_rewards_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_workout_rewards
    ADD CONSTRAINT daily_workout_rewards_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: email_verification_status email_verification_status_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_verification_status
    ADD CONSTRAINT email_verification_status_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: follows follows_followed_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follows
    ADD CONSTRAINT follows_followed_id_fkey FOREIGN KEY (followed_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: follows follows_follower_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follows
    ADD CONSTRAINT follows_follower_id_fkey FOREIGN KEY (follower_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: food_favorites food_favorites_food_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.food_favorites
    ADD CONSTRAINT food_favorites_food_id_fkey FOREIGN KEY (food_id) REFERENCES public.foods(id) ON DELETE CASCADE;

--
-- Name: food_favorites food_favorites_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.food_favorites
    ADD CONSTRAINT food_favorites_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: food_logs food_logs_food_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.food_logs
    ADD CONSTRAINT food_logs_food_id_fkey FOREIGN KEY (food_id) REFERENCES public.foods(id) ON DELETE SET NULL;

--
-- Name: food_logs food_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.food_logs
    ADD CONSTRAINT food_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: foods foods_owner_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foods
    ADD CONSTRAINT foods_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: gift_code_redemptions gift_code_redemptions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gift_code_redemptions
    ADD CONSTRAINT gift_code_redemptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: google_calendar_connections google_calendar_connections_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_connections
    ADD CONSTRAINT google_calendar_connections_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: google_calendar_event_links google_calendar_event_links_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_event_links
    ADD CONSTRAINT google_calendar_event_links_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: google_calendar_imports google_calendar_imports_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_imports
    ADD CONSTRAINT google_calendar_imports_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: google_calendar_oauth_states google_calendar_oauth_states_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.google_calendar_oauth_states
    ADD CONSTRAINT google_calendar_oauth_states_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: launch_conversions launch_conversions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.launch_conversions
    ADD CONSTRAINT launch_conversions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: leaderboard_podium_history leaderboard_podium_history_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leaderboard_podium_history
    ADD CONSTRAINT leaderboard_podium_history_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: level_pass_orders level_pass_orders_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.level_pass_orders
    ADD CONSTRAINT level_pass_orders_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: level_reward_claims level_reward_claims_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.level_reward_claims
    ADD CONSTRAINT level_reward_claims_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: mission_gift_claims mission_gift_claims_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mission_gift_claims
    ADD CONSTRAINT mission_gift_claims_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: nutrition_daily_meal_claims nutrition_daily_meal_claims_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_daily_meal_claims
    ADD CONSTRAINT nutrition_daily_meal_claims_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: nutrition_daily_meal_states nutrition_daily_meal_states_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_daily_meal_states
    ADD CONSTRAINT nutrition_daily_meal_states_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: nutrition_log_batch_idempotency nutrition_log_batch_idempotency_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_log_batch_idempotency
    ADD CONSTRAINT nutrition_log_batch_idempotency_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: nutrition_profiles nutrition_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_profiles
    ADD CONSTRAINT nutrition_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: nutrition_recipe_favorites nutrition_recipe_favorites_recipe_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_recipe_favorites
    ADD CONSTRAINT nutrition_recipe_favorites_recipe_id_fkey FOREIGN KEY (recipe_id) REFERENCES public.nutrition_recipes(id) ON DELETE CASCADE;

--
-- Name: nutrition_recipe_favorites nutrition_recipe_favorites_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_recipe_favorites
    ADD CONSTRAINT nutrition_recipe_favorites_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: nutrition_recipe_items nutrition_recipe_items_food_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_recipe_items
    ADD CONSTRAINT nutrition_recipe_items_food_id_fkey FOREIGN KEY (food_id) REFERENCES public.foods(id) ON DELETE RESTRICT;

--
-- Name: nutrition_recipe_items nutrition_recipe_items_recipe_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_recipe_items
    ADD CONSTRAINT nutrition_recipe_items_recipe_id_fkey FOREIGN KEY (recipe_id) REFERENCES public.nutrition_recipes(id) ON DELETE CASCADE;

--
-- Name: nutrition_recipes nutrition_recipes_owner_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_recipes
    ADD CONSTRAINT nutrition_recipes_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_account_care_days plant_account_care_days_care_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_account_care_days
    ADD CONSTRAINT plant_account_care_days_care_plant_id_fkey FOREIGN KEY (care_plant_id) REFERENCES public.user_plants(id);

--
-- Name: plant_account_care_days plant_account_care_days_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_account_care_days
    ADD CONSTRAINT plant_account_care_days_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_boost_executions plant_boost_executions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_boost_executions
    ADD CONSTRAINT plant_boost_executions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_boost_executions plant_boost_executions_user_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_boost_executions
    ADD CONSTRAINT plant_boost_executions_user_plant_id_fkey FOREIGN KEY (user_plant_id) REFERENCES public.user_plants(id) ON DELETE CASCADE;

--
-- Name: plant_boost_state plant_boost_state_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_boost_state
    ADD CONSTRAINT plant_boost_state_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_boost_state plant_boost_state_user_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_boost_state
    ADD CONSTRAINT plant_boost_state_user_plant_id_fkey FOREIGN KEY (user_plant_id) REFERENCES public.user_plants(id) ON DELETE CASCADE;

--
-- Name: plant_collection_operations plant_collection_operations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_operations
    ADD CONSTRAINT plant_collection_operations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_collection_reservations plant_collection_reservations_gift_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_reservations
    ADD CONSTRAINT plant_collection_reservations_gift_id_fkey FOREIGN KEY (gift_id) REFERENCES public.plant_gifts(id) ON DELETE CASCADE;

--
-- Name: plant_collection_reservations plant_collection_reservations_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_reservations
    ADD CONSTRAINT plant_collection_reservations_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.plant_collection_catalog(item_id);

--
-- Name: plant_collection_reservations plant_collection_reservations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_reservations
    ADD CONSTRAINT plant_collection_reservations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_collection_state plant_collection_state_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_collection_state
    ADD CONSTRAINT plant_collection_state_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_daily_progress plant_daily_progress_user_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_daily_progress
    ADD CONSTRAINT plant_daily_progress_user_plant_id_fkey FOREIGN KEY (user_plant_id) REFERENCES public.user_plants(id) ON DELETE CASCADE;

--
-- Name: plant_gifts plant_gifts_growth_reward_day_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_gifts
    ADD CONSTRAINT plant_gifts_growth_reward_day_fkey FOREIGN KEY (growth_reward_day) REFERENCES public.plant_growth_rewards(reward_day);

--
-- Name: plant_gifts plant_gifts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_gifts
    ADD CONSTRAINT plant_gifts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_gifts plant_gifts_user_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_gifts
    ADD CONSTRAINT plant_gifts_user_plant_id_fkey FOREIGN KEY (user_plant_id) REFERENCES public.user_plants(id) ON DELETE CASCADE;

--
-- Name: plant_growth_reward_claims plant_growth_reward_claims_reward_day_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_growth_reward_claims
    ADD CONSTRAINT plant_growth_reward_claims_reward_day_fkey FOREIGN KEY (reward_day) REFERENCES public.plant_growth_rewards(reward_day);

--
-- Name: plant_growth_reward_claims plant_growth_reward_claims_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_growth_reward_claims
    ADD CONSTRAINT plant_growth_reward_claims_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_growth_reward_claims plant_growth_reward_claims_user_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_growth_reward_claims
    ADD CONSTRAINT plant_growth_reward_claims_user_plant_id_fkey FOREIGN KEY (user_plant_id) REFERENCES public.user_plants(id) ON DELETE CASCADE;

--
-- Name: plant_passive_claim_executions plant_passive_claim_executions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_passive_claim_executions
    ADD CONSTRAINT plant_passive_claim_executions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_passive_claim_executions plant_passive_claim_executions_user_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_passive_claim_executions
    ADD CONSTRAINT plant_passive_claim_executions_user_plant_id_fkey FOREIGN KEY (user_plant_id) REFERENCES public.user_plants(id) ON DELETE CASCADE;

--
-- Name: plant_passive_harvest_executions plant_passive_harvest_executions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_passive_harvest_executions
    ADD CONSTRAINT plant_passive_harvest_executions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_passive_harvest_executions plant_passive_harvest_executions_user_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_passive_harvest_executions
    ADD CONSTRAINT plant_passive_harvest_executions_user_plant_id_fkey FOREIGN KEY (user_plant_id) REFERENCES public.user_plants(id) ON DELETE CASCADE;

--
-- Name: plant_passive_wallet plant_passive_wallet_user_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_passive_wallet
    ADD CONSTRAINT plant_passive_wallet_user_plant_id_fkey FOREIGN KEY (user_plant_id) REFERENCES public.user_plants(id) ON DELETE CASCADE;

--
-- Name: plant_pending_leaves plant_pending_leaves_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_pending_leaves
    ADD CONSTRAINT plant_pending_leaves_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_pending_leaves plant_pending_leaves_user_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_pending_leaves
    ADD CONSTRAINT plant_pending_leaves_user_plant_id_fkey FOREIGN KEY (user_plant_id) REFERENCES public.user_plants(id) ON DELETE CASCADE;

--
-- Name: plant_phrase_slot_purchases plant_phrase_slot_purchases_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_phrase_slot_purchases
    ADD CONSTRAINT plant_phrase_slot_purchases_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_species_reward_tracks plant_species_reward_tracks_reward_day_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_species_reward_tracks
    ADD CONSTRAINT plant_species_reward_tracks_reward_day_fkey FOREIGN KEY (reward_day) REFERENCES public.plant_growth_rewards(reward_day);

--
-- Name: plant_species_reward_tracks plant_species_reward_tracks_species_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_species_reward_tracks
    ADD CONSTRAINT plant_species_reward_tracks_species_id_fkey FOREIGN KEY (species_id) REFERENCES public.plant_species(id);

--
-- Name: plant_water_logs plant_water_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_water_logs
    ADD CONSTRAINT plant_water_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: plant_water_logs plant_water_logs_user_plant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plant_water_logs
    ADD CONSTRAINT plant_water_logs_user_plant_id_fkey FOREIGN KEY (user_plant_id) REFERENCES public.user_plants(id) ON DELETE CASCADE;

--
-- Name: profile_likes profile_likes_liked_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_likes
    ADD CONSTRAINT profile_likes_liked_id_fkey FOREIGN KEY (liked_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: profile_likes profile_likes_liker_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_likes
    ADD CONSTRAINT profile_likes_liker_id_fkey FOREIGN KEY (liker_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: profile_views profile_views_viewed_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_views
    ADD CONSTRAINT profile_views_viewed_id_fkey FOREIGN KEY (viewed_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: profile_views profile_views_viewer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_views
    ADD CONSTRAINT profile_views_viewer_id_fkey FOREIGN KEY (viewer_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: push_delivery_log push_delivery_log_subscription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_delivery_log
    ADD CONSTRAINT push_delivery_log_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES public.push_subscriptions(id) ON DELETE CASCADE;

--
-- Name: push_subscriptions push_subscriptions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: quest_assignments quest_assignments_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quest_assignments
    ADD CONSTRAINT quest_assignments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: quest_claims quest_claims_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quest_claims
    ADD CONSTRAINT quest_claims_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: reward_code_redemptions reward_code_redemptions_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reward_code_redemptions
    ADD CONSTRAINT reward_code_redemptions_code_fkey FOREIGN KEY (code) REFERENCES public.reward_codes(code) ON DELETE CASCADE;

--
-- Name: reward_code_redemptions reward_code_redemptions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reward_code_redemptions
    ADD CONSTRAINT reward_code_redemptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: routine_block_logs routine_block_logs_block_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_block_logs
    ADD CONSTRAINT routine_block_logs_block_id_fkey FOREIGN KEY (block_id) REFERENCES public.routine_blocks(id) ON DELETE CASCADE;

--
-- Name: routine_block_logs routine_block_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_block_logs
    ADD CONSTRAINT routine_block_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: routine_blocks routine_blocks_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_blocks
    ADD CONSTRAINT routine_blocks_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: routine_day_bonuses routine_day_bonuses_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_day_bonuses
    ADD CONSTRAINT routine_day_bonuses_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: routine_imports routine_imports_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_imports
    ADD CONSTRAINT routine_imports_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: routine_items routine_items_activity_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_items
    ADD CONSTRAINT routine_items_activity_id_fkey FOREIGN KEY (activity_id) REFERENCES public.activities(id) ON DELETE CASCADE;

--
-- Name: routine_items routine_items_routine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routine_items
    ADD CONSTRAINT routine_items_routine_id_fkey FOREIGN KEY (routine_id) REFERENCES public.routines(id) ON DELETE CASCADE;

--
-- Name: routines routines_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.routines
    ADD CONSTRAINT routines_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: saved_workout_slot_purchases saved_workout_slot_purchases_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_workout_slot_purchases
    ADD CONSTRAINT saved_workout_slot_purchases_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: support_messages support_messages_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_messages
    ADD CONSTRAINT support_messages_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: user_plant_pots user_plant_pots_pot_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_plant_pots
    ADD CONSTRAINT user_plant_pots_pot_id_fkey FOREIGN KEY (pot_id) REFERENCES public.plant_pots(id);

--
-- Name: user_plant_pots user_plant_pots_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_plant_pots
    ADD CONSTRAINT user_plant_pots_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: user_plant_settings user_plant_settings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_plant_settings
    ADD CONSTRAINT user_plant_settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: user_plants user_plants_species_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_plants
    ADD CONSTRAINT user_plants_species_id_fkey FOREIGN KEY (species_id) REFERENCES public.plant_species(id);

--
-- Name: user_plants user_plants_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_plants
    ADD CONSTRAINT user_plants_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: user_reports user_reports_reported_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_reports
    ADD CONSTRAINT user_reports_reported_id_fkey FOREIGN KEY (reported_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: user_reports user_reports_reporter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_reports
    ADD CONSTRAINT user_reports_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: user_reports user_reports_revisado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_reports
    ADD CONSTRAINT user_reports_revisado_por_fkey FOREIGN KEY (revisado_por) REFERENCES public.profiles(id) ON DELETE SET NULL;

--
-- Name: weight_logs weight_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weight_logs
    ADD CONSTRAINT weight_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: workout_completion_feedback workout_completion_feedback_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_completion_feedback
    ADD CONSTRAINT workout_completion_feedback_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: workout_completion_feedback workout_completion_feedback_workout_history_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_completion_feedback
    ADD CONSTRAINT workout_completion_feedback_workout_history_id_fkey FOREIGN KEY (workout_history_id) REFERENCES public.workout_history(id) ON DELETE CASCADE;

--
-- Name: workout_history workout_history_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_history
    ADD CONSTRAINT workout_history_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

--
-- Name: active_days; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.active_days ENABLE ROW LEVEL SECURITY;

--
-- Name: activities; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;

--
-- Name: activity_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: admin_test_code_executions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.admin_test_code_executions ENABLE ROW LEVEL SECURITY;

--
-- Name: admin_test_state; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.admin_test_state ENABLE ROW LEVEL SECURITY;

--
-- Name: auth_rate_limits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.auth_rate_limits ENABLE ROW LEVEL SECURITY;

--
-- Name: auth_token_revocations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.auth_token_revocations ENABLE ROW LEVEL SECURITY;

--
-- Name: daily_goal_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.daily_goal_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: daily_harvest_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.daily_harvest_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: daily_reward_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.daily_reward_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: daily_workout_rewards; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.daily_workout_rewards ENABLE ROW LEVEL SECURITY;

--
-- Name: email_verification_status; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.email_verification_status ENABLE ROW LEVEL SECURITY;

--
-- Name: food_favorites; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.food_favorites ENABLE ROW LEVEL SECURITY;

--
-- Name: food_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.food_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: foods; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.foods ENABLE ROW LEVEL SECURITY;

--
-- Name: gift_code_redemptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.gift_code_redemptions ENABLE ROW LEVEL SECURITY;

--
-- Name: google_calendar_connections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.google_calendar_connections ENABLE ROW LEVEL SECURITY;

--
-- Name: google_calendar_event_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.google_calendar_event_links ENABLE ROW LEVEL SECURITY;

--
-- Name: google_calendar_imports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.google_calendar_imports ENABLE ROW LEVEL SECURITY;

--
-- Name: google_calendar_oauth_states; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.google_calendar_oauth_states ENABLE ROW LEVEL SECURITY;

--
-- Name: health_ping; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.health_ping ENABLE ROW LEVEL SECURITY;

--
-- Name: launch_conversions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.launch_conversions ENABLE ROW LEVEL SECURITY;

--
-- Name: level_pass_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.level_pass_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: level_reward_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.level_reward_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: mission_gift_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.mission_gift_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: nutrition_daily_meal_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.nutrition_daily_meal_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: nutrition_daily_meal_states; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.nutrition_daily_meal_states ENABLE ROW LEVEL SECURITY;

--
-- Name: nutrition_log_batch_idempotency; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.nutrition_log_batch_idempotency ENABLE ROW LEVEL SECURITY;

--
-- Name: nutrition_profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.nutrition_profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: nutrition_recipe_favorites; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.nutrition_recipe_favorites ENABLE ROW LEVEL SECURITY;

--
-- Name: nutrition_recipe_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.nutrition_recipe_items ENABLE ROW LEVEL SECURITY;

--
-- Name: nutrition_recipes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.nutrition_recipes ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_account_care_days; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_account_care_days ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_boost_executions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_boost_executions ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_boost_state; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_boost_state ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_collection_catalog; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_collection_catalog ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_collection_config; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_collection_config ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_collection_operations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_collection_operations ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_collection_reservations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_collection_reservations ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_collection_state; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_collection_state ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_daily_progress; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_daily_progress ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_gift_config; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_gift_config ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_gifts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_gifts ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_growth_reward_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_growth_reward_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_growth_rewards; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_growth_rewards ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_passive_claim_executions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_passive_claim_executions ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_passive_harvest_executions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_passive_harvest_executions ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_passive_wallet; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_passive_wallet ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_pending_leaves; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_pending_leaves ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_phrase_slot_prices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_phrase_slot_prices ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_phrase_slot_purchases; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_phrase_slot_purchases ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_pots; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_pots ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_species; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_species ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_species_reward_tracks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_species_reward_tracks ENABLE ROW LEVEL SECURITY;

--
-- Name: plant_water_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plant_water_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: push_delivery_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.push_delivery_log ENABLE ROW LEVEL SECURITY;

--
-- Name: push_subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: quest_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.quest_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: quest_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.quest_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: reward_code_redemptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.reward_code_redemptions ENABLE ROW LEVEL SECURITY;

--
-- Name: reward_codes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.reward_codes ENABLE ROW LEVEL SECURITY;

--
-- Name: routine_block_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.routine_block_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: routine_blocks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.routine_blocks ENABLE ROW LEVEL SECURITY;

--
-- Name: routine_day_bonuses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.routine_day_bonuses ENABLE ROW LEVEL SECURITY;

--
-- Name: routine_imports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.routine_imports ENABLE ROW LEVEL SECURITY;

--
-- Name: routine_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.routine_items ENABLE ROW LEVEL SECURITY;

--
-- Name: routines; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.routines ENABLE ROW LEVEL SECURITY;

--
-- Name: saved_workout_slot_purchases; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.saved_workout_slot_purchases ENABLE ROW LEVEL SECURITY;

--
-- Name: support_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: user_plant_pots; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_plant_pots ENABLE ROW LEVEL SECURITY;

--
-- Name: user_plant_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_plant_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: user_plants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_plants ENABLE ROW LEVEL SECURITY;

--
-- Name: weight_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.weight_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: workout_completion_feedback; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workout_completion_feedback ENABLE ROW LEVEL SECURITY;

--
-- Name: workout_history; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workout_history ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

