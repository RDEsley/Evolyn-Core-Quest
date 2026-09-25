-- Keep progression advancement tied to a workout history row so an ambiguous
-- response can be retried without skipping or repeating a completed round.
alter table public.workout_history
  add column if not exists progression_applied_at timestamptz default pg_catalog.now(),
  add column if not exists progression_round_completed boolean not null default false;

-- Existing rows and inserts from the previous server version are marked as
-- already processed. The new repository explicitly inserts NULL for a fresh
-- completion so the retryable RPC can apply its effects.

create or replace function public.apply_workout_completion_progression(
  p_user_id uuid,
  p_workout_history_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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
$$;

revoke all on function public.apply_workout_completion_progression(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.apply_workout_completion_progression(uuid, uuid)
  to service_role;
