-- Admin-only QA tools. Public gift-code history remains immutable, but no
-- public redemption function remains callable after this migration.

create table public.admin_test_code_executions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  execution_id uuid not null,
  code text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, execution_id)
);

create table public.admin_test_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  evolution_preview_enabled boolean not null default false,
  evolution_claimed_levels integer[] not null default '{}',
  mission_preview_id text,
  updated_at timestamptz not null default now()
);

alter table public.admin_test_code_executions enable row level security;
alter table public.admin_test_state enable row level security;
revoke all on table public.admin_test_code_executions from public, anon, authenticated;
revoke all on table public.admin_test_state from public, anon, authenticated;
grant all on table public.admin_test_code_executions to service_role;
grant all on table public.admin_test_state to service_role;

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
    v_xp := jsonb_set(v_xp, '{activity_ganho_hoje}', to_jsonb(250), true);
    v_xp := jsonb_set(v_xp, '{ganho_hoje}', to_jsonb(greatest(250, coalesce((v_xp->>'ganho_hoje')::integer, 0))), true);
    delete from public.daily_reward_claims where user_id = p_user_id and day_key = p_today;
    insert into public.daily_reward_claims(user_id, day_key, unlocked_at) values (p_user_id, p_today, now());
    update public.profiles set xp_diario = v_xp, updated_at = now() where id = p_user_id;
    v_result := v_result || jsonb_build_object('activity_xp_today', 250, 'daily_gift_ready', true);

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

create or replace function public.claim_admin_test_level_rewards(
  p_user_id uuid,
  p_levels integer[]
)
returns integer[]
language plpgsql
security invoker
set search_path = ''
as $$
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

drop function if exists public.redeem_public_gift_code_atomic(uuid, text);
revoke all on function public.execute_admin_test_code(uuid, uuid, text, date, jsonb) from public, anon, authenticated;
revoke all on function public.claim_admin_test_level_rewards(uuid, integer[]) from public, anon, authenticated;
grant execute on function public.execute_admin_test_code(uuid, uuid, text, date, jsonb) to service_role;
grant execute on function public.claim_admin_test_level_rewards(uuid, integer[]) to service_role;
