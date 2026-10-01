-- Separate the activity gift goal from the internal activity/note XP pool.

create or replace function public.evolyn_apply_economy_delta(
  p_user_id uuid,
  p_day_key date,
  p_xp integer default 0,
  p_activity_xp integer default 0,
  p_workout_xp integer default 0,
  p_leaves integer default 0,
  p_golden integer default 0,
  p_frozen integer default 0,
  p_cosmetic_id text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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

revoke all on function public.evolyn_apply_economy_delta(uuid, date, integer, integer, integer, integer, integer, integer, text) from public, anon, authenticated;
grant execute on function public.evolyn_apply_economy_delta(uuid, date, integer, integer, integer, integer, integer, integer, text) to service_role;

create or replace function public.complete_activity_atomic(
  p_user_id uuid,
  p_activity_id uuid,
  p_client_completion_id uuid,
  p_kind text,
  p_day_key date,
  p_completed_at timestamptz,
  p_occurrence_key text,
  p_routine_id uuid,
  p_metrics jsonb,
  p_note text,
  p_duration_min integer,
  p_value numeric,
  p_source text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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

revoke all on function public.complete_activity_atomic(uuid, uuid, uuid, text, date, timestamptz, text, uuid, jsonb, text, integer, numeric, text) from public, anon, authenticated;
grant execute on function public.complete_activity_atomic(uuid, uuid, uuid, text, date, timestamptz, text, uuid, jsonb, text, integer, numeric, text) to service_role;

create or replace function public.award_quick_note_atomic(
  p_user_id uuid,
  p_item_id text,
  p_day_key date
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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

revoke all on function public.award_quick_note_atomic(uuid, text, date) from public, anon, authenticated;
grant execute on function public.award_quick_note_atomic(uuid, text, date) to service_role;

-- The daily gift is unlocked by Meta points; its reward still uses the existing economy flow.
create or replace function public.evolyn_claim_daily_gift_atomic_impl(
  p_user_id uuid,
  p_day_key date,
  p_reward jsonb,
  p_reward_non_xp jsonb,
  p_use_pity boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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

  update public.daily_reward_claims set reward_type = v_type, reward_payload = v_reward
  where user_id = p_user_id and day_key = p_day_key returning * into v_claim;
  return jsonb_build_object(
    'status', 'awarded', 'reward', v_reward, 'claimed_at', v_claim.claimed_at,
    'grant', v_grant, 'pity', v_pick
  );
end;
$$;

revoke all on function public.evolyn_claim_daily_gift_atomic_impl(uuid, date, jsonb, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.evolyn_claim_daily_gift_atomic_impl(uuid, date, jsonb, jsonb, boolean)
  to service_role;

create or replace function public.claim_daily_gift_atomic(
  p_user_id uuid, p_day_key date, p_reward jsonb, p_reward_non_xp jsonb
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select public.evolyn_claim_daily_gift_atomic_impl(p_user_id, p_day_key, p_reward, p_reward_non_xp, true);
$$;
revoke all on function public.claim_daily_gift_atomic(uuid, date, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.claim_daily_gift_atomic(uuid, date, jsonb, jsonb) to service_role;

create or replace function public.claim_daily_gift_atomic(
  p_user_id uuid, p_day_key date, p_reward jsonb
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select public.evolyn_claim_daily_gift_atomic_impl(p_user_id, p_day_key, p_reward, '{}'::jsonb, false);
$$;
revoke all on function public.claim_daily_gift_atomic(uuid, date, jsonb) from public, anon, authenticated;
grant execute on function public.claim_daily_gift_atomic(uuid, date, jsonb) to service_role;

-- QA meta mode advances only points and never manufactures activity XP.
create or replace function public.execute_admin_activity_meta_test_code(
  p_user_id uuid,
  p_execution_id uuid,
  p_today date
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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
revoke all on function public.execute_admin_activity_meta_test_code(uuid, uuid, date)
  from public, anon, authenticated;
grant execute on function public.execute_admin_activity_meta_test_code(uuid, uuid, date)
  to service_role;

create or replace function public.execute_admin_reset_test_code(
  p_user_id uuid,
  p_execution_id uuid,
  p_today date
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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
revoke all on function public.execute_admin_reset_test_code(uuid, uuid, date)
  from public, anon, authenticated;
grant execute on function public.execute_admin_reset_test_code(uuid, uuid, date)
  to service_role;
