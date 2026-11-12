-- Rotina 1.0: blocos semanais com horário, registros por dia e conclusão atômica.
-- Aditiva: Atividades/Rotinas antigas continuam intactas como histórico.

create table if not exists public.routine_blocks (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 48),
  icon text not null default 'circle-check',
  tone text not null default 'rotina',
  kind text not null default 'task' check (kind in ('task', 'notice')),
  start_time text check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duration_min integer not null default 30 check (duration_min between 5 and 720),
  weekdays smallint[] not null default '{}',
  once_date date,
  reminder jsonb not null default '{"enabled":true,"offset_min":0,"at_end":false,"follow_up":false}'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  legacy_ref text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (once_date is not null or cardinality(weekdays) > 0)
);

create index if not exists idx_routine_blocks_user_live
  on public.routine_blocks (user_id) where archived_at is null;
create unique index if not exists idx_routine_blocks_user_legacy
  on public.routine_blocks (user_id, legacy_ref) where legacy_ref is not null;

create table if not exists public.routine_block_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  block_id uuid not null references public.routine_blocks (id) on delete cascade,
  day_key date not null,
  status text not null check (status in ('done', 'skipped', 'undone')),
  completed_at timestamptz not null default now(),
  on_time boolean not null default false,
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  last_op_id uuid not null,
  unique (user_id, block_id, day_key)
);

create index if not exists idx_routine_block_logs_user_day
  on public.routine_block_logs (user_id, day_key desc);

create table if not exists public.routine_day_bonuses (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day_key date not null,
  xp integer not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day_key)
);

create table if not exists public.routine_imports (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  blocks_created integer not null default 0,
  imported_at timestamptz not null default now()
);

alter table public.routine_blocks enable row level security;
alter table public.routine_block_logs enable row level security;
alter table public.routine_day_bonuses enable row level security;
alter table public.routine_imports enable row level security;

revoke all on table public.routine_blocks from public, anon, authenticated;
revoke all on table public.routine_block_logs from public, anon, authenticated;
revoke all on table public.routine_day_bonuses from public, anon, authenticated;
revoke all on table public.routine_imports from public, anon, authenticated;
grant all on table public.routine_blocks to service_role;
grant all on table public.routine_block_logs to service_role;
grant all on table public.routine_day_bonuses to service_role;
grant all on table public.routine_imports to service_role;

-- Regras de XP espelhadas em shared/economy/xp-rules.ts (teste de paridade no servidor).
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
  v_awarded integer := 0;
  v_bonus integer := 0;
  v_done_before integer := 0;
  v_xp_today integer := 0;
  v_tasks integer := 0;
  v_done integer := 0;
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
      'xp', 0, 'perfect_day_bonus', 0);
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

  if p_status = 'done' and v_block.kind = 'task' and v_log.xp_awarded = 0 then
    select count(*)::integer into v_done_before from public.routine_block_logs
    where user_id = p_user_id and day_key = p_day_key and status = 'done' and id <> v_log.id;
    select coalesce(sum(xp_awarded), 0)::integer into v_xp_today from public.routine_block_logs
    where user_id = p_user_id and day_key = p_day_key;
    v_xp_today := v_xp_today + coalesce((select xp from public.routine_day_bonuses where user_id = p_user_id and day_key = p_day_key), 0);

    v_awarded := case when v_done_before < c_full_blocks
      then c_block_xp + case when coalesce(p_on_time, false) then c_on_time_xp else 0 end
      else c_extra_xp end;
    v_awarded := greatest(0, least(v_awarded, c_daily_cap - v_xp_today));
    update public.routine_block_logs set xp_awarded = v_awarded where id = v_log.id returning * into v_log;
    v_delta := v_awarded;

    -- Dia perfeito: todas as tarefas do dia concluídas (uma vez por dia).
    select count(*)::integer into v_tasks from public.routine_blocks b
    where b.user_id = p_user_id and b.kind = 'task'
      and (b.archived_at is null or b.archived_at::date > p_day_key)
      and (b.once_date = p_day_key or (b.once_date is null and extract(dow from p_day_key)::smallint = any (b.weekdays)));
    select count(*)::integer into v_done from public.routine_block_logs l
    join public.routine_blocks b on b.id = l.block_id
    where l.user_id = p_user_id and l.day_key = p_day_key and l.status = 'done' and b.kind = 'task';
    if v_tasks >= c_perfect_min and v_done >= v_tasks
      and not exists (select 1 from public.routine_day_bonuses where user_id = p_user_id and day_key = p_day_key) then
      v_bonus := greatest(0, least(c_perfect_xp, c_daily_cap - v_xp_today - v_awarded));
      insert into public.routine_day_bonuses (user_id, day_key, xp) values (p_user_id, p_day_key, v_bonus);
      v_delta := v_delta + v_bonus;
    end if;
  elsif p_status <> 'done' and v_log.xp_awarded > 0 then
    -- Desfazer devolve o XP do bloco; concluir de novo recalcula. Não dá para acumular.
    v_delta := -v_log.xp_awarded;
    update public.routine_block_logs set xp_awarded = 0 where id = v_log.id returning * into v_log;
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
    'xp', v_delta, 'perfect_day_bonus', v_bonus,
    'xp_before', coalesce((v_gam->>'nivel_xp')::bigint, 0) - v_delta,
    'xp_after', coalesce((v_gam->>'nivel_xp')::bigint, 0)
  );
end;
$$;

revoke all on function public.complete_routine_block_atomic(uuid, uuid, uuid, date, text, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.complete_routine_block_atomic(uuid, uuid, uuid, date, text, timestamptz, boolean)
  to service_role;
