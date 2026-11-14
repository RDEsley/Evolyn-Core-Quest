-- Rotina: o XP passa a ser pago uma vez por dia, quando todas as tarefas do dia estão
-- concluídas (antes era por bloco). Marcar e desmarcar não acumula nem devolve XP.
-- Regras espelhadas em shared/economy/xp-rules.ts (routineDayXp).
-- O prêmio do dia fica em routine_day_bonuses (uma linha por conta e dia).

create or replace function public.complete_routine_block_atomic(
  p_user_id uuid,
  p_block_id uuid,
  p_op_id uuid,
  p_day_key date,
  p_status text,
  p_completed_at timestamptz,
  p_on_time boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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

revoke all on function public.complete_routine_block_atomic(uuid, uuid, uuid, date, text, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.complete_routine_block_atomic(uuid, uuid, uuid, date, text, timestamptz, boolean)
  to service_role;
