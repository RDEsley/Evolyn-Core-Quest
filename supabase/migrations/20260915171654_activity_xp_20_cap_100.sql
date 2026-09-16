-- Economy 2.0: atividade full 30 -> 20 XP; teto diario 250 -> 100.
-- Atualiza complete_activity_atomic, claim_daily_gift_atomic e codigo QA meta.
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
  v_used integer;
  v_base integer;
  v_bonus integer := 0;
  v_awarded integer;
  v_metrics jsonb := coalesce(p_metrics, '{}'::jsonb);
  v_grant jsonb;
begin
  if p_kind not in ('full', 'minimum') or p_source not in ('quick', 'routine') then
    raise exception using errcode = 'P0001', message = 'invalid_activity_completion';
  end if;
  select * into v_activity from public.activities
  where id = p_activity_id and user_id = p_user_id and archived_at is null;
  if not found then raise exception using errcode = 'P0002', message = 'activity_not_found'; end if;
  select coalesce(xp_diario, '{}'::jsonb) into v_xp_day from public.profiles
  where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  select * into v_existing from public.activity_logs
  where user_id = p_user_id and client_completion_id = p_client_completion_id;
  if found then return jsonb_build_object('status', 'duplicate', 'log', to_jsonb(v_existing)); end if;

  v_base := case when exists (
    select 1 from public.activity_logs where user_id = p_user_id and activity_id = p_activity_id and day_key = p_day_key
  ) then 0 when p_kind = 'minimum' then 10 else 20 end;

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

  if coalesce(v_xp_day->>'data_reset', '') <> p_day_key::text then v_used := 0;
  else v_used := greatest(0, coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0)); end if;
  v_awarded := least(v_base + v_bonus, greatest(0, 100 - v_used));
  v_bonus := least(v_bonus, greatest(0, v_awarded - v_base));
  if v_bonus > 0 then
    v_metrics := jsonb_set(v_metrics, '{routine_bonus_xp}', to_jsonb(v_bonus), true);
  else
    v_metrics := v_metrics - 'routine_bonus_xp';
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
  return jsonb_build_object('status', 'awarded', 'log', to_jsonb(v_log), 'xp', v_awarded,
    'routine_bonus_xp', v_bonus, 'first_of_day', v_base > 0, 'grant', v_grant);
end;
$$;

revoke all on function public.complete_activity_atomic(uuid, uuid, uuid, text, date, timestamptz, text, uuid, jsonb, text, integer, numeric, text) from public, anon, authenticated;
grant execute on function public.complete_activity_atomic(uuid, uuid, uuid, text, date, timestamptz, text, uuid, jsonb, text, integer, numeric, text) to service_role;

-- Daily gift: 4-arg overload with non-XP alternate for pity.
create or replace function public.claim_daily_gift_atomic(
  p_user_id uuid,
  p_day_key date,
  p_reward jsonb,
  p_reward_non_xp jsonb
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
  select coalesce(xp_diario, '{}'::jsonb) into v_xp_day
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  if coalesce(v_xp_day->>'data_reset', '') <> p_day_key::text
    or coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0) < 100 then
    raise exception using errcode = 'P0001', message = 'daily_gift_locked';
  end if;

  insert into public.daily_reward_claims (user_id, day_key, unlocked_at)
  values (p_user_id, p_day_key, now()) on conflict (user_id, day_key) do nothing;
  select * into v_claim from public.daily_reward_claims
  where user_id = p_user_id and day_key = p_day_key for update;
  if v_claim.claimed_at is not null and v_claim.reward_payload is not null then
    return jsonb_build_object('status', 'already_claimed', 'reward', v_claim.reward_payload, 'claimed_at', v_claim.claimed_at);
  end if;

  -- Reserve claim before pity/grant so losers of the race never mutate pity.
  update public.daily_reward_claims
  set claimed_at = now()
  where user_id = p_user_id and day_key = p_day_key and claimed_at is null
  returning * into v_claim;
  if not found then
    select * into v_claim from public.daily_reward_claims
    where user_id = p_user_id and day_key = p_day_key;
    return jsonb_build_object('status', 'already_claimed', 'reward', v_claim.reward_payload, 'claimed_at', v_claim.claimed_at);
  end if;

  v_pick := public.evolyn_pick_gift_reward_with_pity(p_user_id, p_reward, p_reward_non_xp);
  v_reward := v_pick->'reward';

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
    'status', 'awarded',
    'reward', v_reward,
    'claimed_at', v_claim.claimed_at,
    'grant', v_grant,
    'pity', v_pick
  );
end;
$$;

revoke all on function public.claim_daily_gift_atomic(uuid, date, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.claim_daily_gift_atomic(uuid, date, jsonb, jsonb)
  to service_role;

create or replace function public.claim_daily_gift_atomic(
  p_user_id uuid,
  p_day_key date,
  p_reward jsonb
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
begin
  select coalesce(xp_diario, '{}'::jsonb) into v_xp_day
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  if coalesce(v_xp_day->>'data_reset', '') <> p_day_key::text
    or coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0) < 100 then
    raise exception using errcode = 'P0001', message = 'daily_gift_locked';
  end if;

  insert into public.daily_reward_claims (user_id, day_key, unlocked_at)
  values (p_user_id, p_day_key, now()) on conflict (user_id, day_key) do nothing;
  select * into v_claim from public.daily_reward_claims
  where user_id = p_user_id and day_key = p_day_key for update;
  if v_claim.claimed_at is not null and v_claim.reward_payload is not null then
    return jsonb_build_object('status', 'already_claimed', 'reward', v_claim.reward_payload, 'claimed_at', v_claim.claimed_at);
  end if;

  v_type := p_reward->>'type';
  if v_type = 'xp' then
    v_amount := coalesce((p_reward->>'xp')::integer, 0);
    if v_amount not in (25, 35, 50) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_amount, 0, 0, 0, 0, 0, null);
  elsif v_type = 'leaves' then
    v_amount := coalesce((p_reward->>'leaves')::integer, 0);
    if not (v_amount between 10 and 30 or (coalesce((p_reward->>'fallback')::boolean, false) and v_amount = 1000)) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_amount, 0, 0, null);
  elsif v_type = 'golden' then
    v_amount := coalesce((p_reward->>'golden')::integer, 0);
    if not (v_amount between 1 and 3 or (coalesce((p_reward->>'fallback')::boolean, false) and v_amount = 100)) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, v_amount, 0, null);
  elsif v_type = 'frozen' then
    if coalesce((p_reward->>'frozen')::integer, 0) <> 1 then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 1, null);
  elsif v_type in ('legendary_border', 'mythic_title', 'secret') then
    if nullif(trim(p_reward->>'cosmetic_id'), '') is null then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 0, p_reward->>'cosmetic_id');
  else
    raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward';
  end if;

  update public.daily_reward_claims set claimed_at = now(), reward_type = v_type, reward_payload = p_reward
  where user_id = p_user_id and day_key = p_day_key returning * into v_claim;
  return jsonb_build_object('status', 'awarded', 'reward', p_reward, 'claimed_at', v_claim.claimed_at, 'grant', v_grant);
end;
$$;
revoke all on function public.claim_daily_gift_atomic(uuid, date, jsonb) from public, anon, authenticated;
grant execute on function public.claim_daily_gift_atomic(uuid, date, jsonb) to service_role;

create or replace function public.execute_admin_test_code(
  p_user_id uuid,
  p_execution_id uuid,
  p_code text,
  p_today date,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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

revoke all on function public.execute_admin_test_code(uuid, uuid, text, date, jsonb) from public, anon, authenticated;
grant execute on function public.execute_admin_test_code(uuid, uuid, text, date, jsonb) to service_role;
