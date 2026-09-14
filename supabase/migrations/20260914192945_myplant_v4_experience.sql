-- MyPlant V4: nomes, preferencias de cuidado e trilha fixa de 30 dias.
-- Operacoes financeiras permanecem server-authoritative e atomicas.

alter table public.user_plants
  add column if not exists display_name text not null default 'Broto Evolyn';

alter table public.user_plants
  drop constraint if exists user_plants_display_name_check;
alter table public.user_plants
  add constraint user_plants_display_name_check
  check (char_length(trim(display_name)) between 2 and 24);

alter table public.user_plant_settings
  add column if not exists reminders_enabled boolean not null default false,
  add column if not exists reminder_start time without time zone not null default '08:00',
  add column if not exists reminder_end time without time zone not null default '20:00',
  add column if not exists reminder_interval_minutes integer not null default 180,
  add column if not exists cup_size_ml integer not null default 250;

alter table public.user_plant_settings
  drop constraint if exists user_plant_settings_reminder_interval_check,
  drop constraint if exists user_plant_settings_cup_size_check;
alter table public.user_plant_settings
  add constraint user_plant_settings_reminder_interval_check
    check (reminder_interval_minutes in (60, 120, 180, 240)),
  add constraint user_plant_settings_cup_size_check
    check (cup_size_ml in (150, 200, 250, 300, 350, 500));

create table public.plant_growth_rewards (
  reward_day integer primary key check (reward_day between 1 and 30),
  leaves integer not null default 0 check (leaves >= 0),
  golden_leaves integer not null default 0 check (golden_leaves >= 0),
  created_at timestamptz not null default now(),
  check (leaves > 0 or golden_leaves > 0)
);

insert into public.plant_growth_rewards (reward_day, leaves, golden_leaves) values
  (1, 8, 0), (2, 8, 0), (3, 10, 0), (4, 10, 0), (5, 20, 0),
  (6, 12, 0), (7, 0, 1), (8, 12, 0), (9, 14, 0), (10, 35, 0),
  (11, 14, 0), (12, 16, 0), (13, 16, 0), (14, 0, 1), (15, 45, 0),
  (16, 18, 0), (17, 18, 0), (18, 20, 0), (19, 20, 0), (20, 60, 0),
  (21, 0, 1), (22, 22, 0), (23, 24, 0), (24, 24, 0), (25, 80, 0),
  (26, 26, 0), (27, 28, 0), (28, 0, 1), (29, 30, 0), (30, 120, 2)
on conflict (reward_day) do update set
  leaves = excluded.leaves,
  golden_leaves = excluded.golden_leaves;

create table public.plant_growth_reward_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  user_plant_id uuid not null references public.user_plants (id) on delete cascade,
  reward_day integer not null references public.plant_growth_rewards (reward_day),
  idempotency_key uuid not null,
  reward_snapshot jsonb not null,
  claimed_at timestamptz not null default now(),
  unique (user_id, idempotency_key),
  unique (user_plant_id, reward_day)
);

create index plant_growth_reward_claims_user_idx
  on public.plant_growth_reward_claims (user_id, claimed_at desc);

alter table public.plant_growth_rewards enable row level security;
alter table public.plant_growth_reward_claims enable row level security;
revoke all on table public.plant_growth_rewards, public.plant_growth_reward_claims
  from public, anon, authenticated;
grant all on table public.plant_growth_rewards, public.plant_growth_reward_claims
  to service_role;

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
  if p_amount_ml <> 250 then
    raise exception using errcode = '22023', message = 'invalid_water_amount';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  v_home := public.myplant_home_atomic(p_user_id, p_day_key);

  select * into v_existing from public.plant_water_logs
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('status', 'already_applied', 'amount_ml', v_existing.amount_ml,
      'growth_advanced', v_existing.growth_advanced);
  end if;

  select * into v_plant from public.user_plants where user_id = p_user_id and equipped for update;
  select * into v_settings from public.user_plant_settings where user_id = p_user_id;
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
    growth_awarded_at = case when v_daily.growth_awarded and growth_awarded_at is null then now() else growth_awarded_at end,
    updated_at = now()
  where user_plant_id = v_plant.id and day_key = p_day_key;

  update public.user_plants set
    growth_day = v_plant.growth_day,
    total_water_ml = total_water_ml + p_amount_ml,
    last_watered_at = now(),
    updated_at = now()
  where id = v_plant.id;

  insert into public.plant_water_logs (
    user_id, user_plant_id, day_key, amount_ml, idempotency_key, growth_advanced
  ) values (p_user_id, v_plant.id, p_day_key, p_amount_ml, p_idempotency_key, v_growth);

  return jsonb_build_object('status', 'watered', 'amount_ml', p_amount_ml,
    'growth_advanced', v_growth);
end;
$$;

revoke all on function public.water_myplant_atomic(uuid, date, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.water_myplant_atomic(uuid, date, integer, uuid)
  to service_role;

create or replace function public.claim_myplant_growth_reward_atomic(
  p_user_id uuid,
  p_day_key date,
  p_reward_day integer,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plant public.user_plants%rowtype;
  v_reward public.plant_growth_rewards%rowtype;
  v_existing public.plant_growth_reward_claims%rowtype;
  v_grant jsonb;
  v_result jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));

  select * into v_existing
  from public.plant_growth_reward_claims
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return v_existing.reward_snapshot || jsonb_build_object('status', 'already_claimed');
  end if;

  select * into v_plant
  from public.user_plants
  where user_id = p_user_id and equipped
  for update;
  if not found then
    perform public.myplant_home_atomic(p_user_id, p_day_key);
    select * into v_plant
    from public.user_plants
    where user_id = p_user_id and equipped
    for update;
  end if;

  select * into v_reward
  from public.plant_growth_rewards
  where reward_day = p_reward_day;
  if not found then
    raise exception using errcode = 'P0001', message = 'myplant_reward_missing';
  end if;
  if p_reward_day > v_plant.growth_day then
    raise exception using errcode = 'P0001', message = 'myplant_reward_locked';
  end if;

  select * into v_existing
  from public.plant_growth_reward_claims
  where user_plant_id = v_plant.id and reward_day = p_reward_day;
  if found then
    return v_existing.reward_snapshot || jsonb_build_object('status', 'already_claimed');
  end if;

  v_grant := public.evolyn_apply_economy_delta(
    p_user_id, p_day_key, 0, 0, 0, v_reward.leaves, v_reward.golden_leaves, 0, null
  );
  v_result := jsonb_build_object(
    'status', 'claimed',
    'reward', jsonb_build_object(
      'day', v_reward.reward_day,
      'leaves', v_reward.leaves,
      'golden_leaves', v_reward.golden_leaves
    ),
    'grant', v_grant
  );

  insert into public.plant_growth_reward_claims (
    user_id, user_plant_id, reward_day, idempotency_key, reward_snapshot
  ) values (p_user_id, v_plant.id, v_reward.reward_day, p_idempotency_key, v_result);

  return v_result;
end;
$$;

revoke all on function public.claim_myplant_growth_reward_atomic(uuid, date, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.claim_myplant_growth_reward_atomic(uuid, date, integer, uuid)
  to service_role;
