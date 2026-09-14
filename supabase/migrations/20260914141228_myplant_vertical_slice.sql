-- MyPlant V3: vertical slice jogável, server-authoritative and idempotent.

create table public.plant_species (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  asset_key text not null,
  passive_leaves_per_day numeric(10, 6) not null default 100 check (passive_leaves_per_day >= 0),
  passive_cap_leaves integer not null default 100 check (passive_cap_leaves > 0),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plant_pots (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  asset_key text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_plant_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  daily_water_goal_ml integer not null default 2000 check (daily_water_goal_ml between 250 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_plants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  species_id uuid not null references public.plant_species (id),
  growth_day integer not null default 0 check (growth_day between 0 and 30),
  total_water_ml bigint not null default 0 check (total_water_ml >= 0),
  equipped boolean not null default false,
  planted_at timestamptz not null default now(),
  last_watered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index user_plants_one_equipped_idx on public.user_plants (user_id) where equipped;
create index user_plants_user_idx on public.user_plants (user_id, created_at desc);
create index user_plants_species_idx on public.user_plants (species_id);

create table public.user_plant_pots (
  user_id uuid not null references public.profiles (id) on delete cascade,
  pot_id uuid not null references public.plant_pots (id),
  equipped boolean not null default false,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, pot_id)
);

create unique index user_plant_pots_one_equipped_idx on public.user_plant_pots (user_id) where equipped;
create index user_plant_pots_pot_idx on public.user_plant_pots (pot_id);

create table public.plant_daily_progress (
  user_plant_id uuid not null references public.user_plants (id) on delete cascade,
  day_key date not null,
  water_ml integer not null default 0 check (water_ml >= 0),
  growth_awarded boolean not null default false,
  growth_awarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_plant_id, day_key)
);

create table public.plant_water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  user_plant_id uuid not null references public.user_plants (id) on delete cascade,
  day_key date not null,
  amount_ml integer not null check (amount_ml = 250),
  idempotency_key uuid not null,
  growth_advanced boolean not null default false,
  watered_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index plant_water_logs_plant_day_idx on public.plant_water_logs (user_plant_id, day_key desc);

create table public.plant_passive_wallet (
  user_plant_id uuid primary key references public.user_plants (id) on delete cascade,
  accrued_leaves numeric(12, 6) not null default 0 check (accrued_leaves >= 0),
  last_generation_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plant_passive_claim_executions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  user_plant_id uuid not null references public.user_plants (id) on delete cascade,
  leaves_awarded integer not null check (leaves_awarded >= 0),
  result_snapshot jsonb not null default '{}'::jsonb,
  claimed_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create index plant_passive_claim_plant_idx on public.plant_passive_claim_executions (user_plant_id);

insert into public.plant_species (slug, name, asset_key)
values ('sprout_01', 'Broto Evolyn', 'sprout-01')
on conflict (slug) do nothing;

insert into public.plant_pots (slug, name, asset_key)
values ('default', 'Vaso natural', 'default')
on conflict (slug) do nothing;

alter table public.plant_species enable row level security;
alter table public.plant_pots enable row level security;
alter table public.user_plant_settings enable row level security;
alter table public.user_plants enable row level security;
alter table public.user_plant_pots enable row level security;
alter table public.plant_daily_progress enable row level security;
alter table public.plant_water_logs enable row level security;
alter table public.plant_passive_wallet enable row level security;
alter table public.plant_passive_claim_executions enable row level security;

revoke all on table public.plant_species, public.plant_pots, public.user_plant_settings,
  public.user_plants, public.user_plant_pots, public.plant_daily_progress,
  public.plant_water_logs, public.plant_passive_wallet,
  public.plant_passive_claim_executions from public, anon, authenticated;
grant all on table public.plant_species, public.plant_pots, public.user_plant_settings,
  public.user_plants, public.user_plant_pots, public.plant_daily_progress,
  public.plant_water_logs, public.plant_passive_wallet,
  public.plant_passive_claim_executions to service_role;

create or replace function public.myplant_home_atomic(p_user_id uuid, p_day_key date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_species public.plant_species%rowtype;
  v_pot public.plant_pots%rowtype;
  v_plant public.user_plants%rowtype;
  v_settings public.user_plant_settings%rowtype;
  v_daily public.plant_daily_progress%rowtype;
  v_wallet public.plant_passive_wallet%rowtype;
  v_elapsed numeric;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  select * into v_species from public.plant_species where slug = 'sprout_01' and enabled;
  select * into v_pot from public.plant_pots where slug = 'default' and enabled;
  if v_species.id is null or v_pot.id is null then
    raise exception using errcode = 'P0001', message = 'myplant_catalog_missing';
  end if;

  insert into public.user_plant_settings (user_id) values (p_user_id)
  on conflict (user_id) do nothing;
  select * into v_settings from public.user_plant_settings where user_id = p_user_id;

  select * into v_plant from public.user_plants where user_id = p_user_id and equipped for update;
  if v_plant.id is null then
    insert into public.user_plants (user_id, species_id, equipped)
    values (p_user_id, v_species.id, true)
    returning * into v_plant;
  end if;

  if not exists (select 1 from public.user_plant_pots where user_id = p_user_id and equipped) then
    insert into public.user_plant_pots (user_id, pot_id, equipped)
    values (p_user_id, v_pot.id, true)
    on conflict (user_id, pot_id) do update set equipped = true;
  end if;
  select p.* into v_pot
  from public.user_plant_pots up
  join public.plant_pots p on p.id = up.pot_id
  where up.user_id = p_user_id and up.equipped;

  insert into public.plant_daily_progress (user_plant_id, day_key)
  values (v_plant.id, p_day_key)
  on conflict (user_plant_id, day_key) do nothing;
  select * into v_daily from public.plant_daily_progress
  where user_plant_id = v_plant.id and day_key = p_day_key;

  insert into public.plant_passive_wallet (user_plant_id)
  values (v_plant.id)
  on conflict (user_plant_id) do nothing;
  select * into v_wallet from public.plant_passive_wallet where user_plant_id = v_plant.id for update;
  v_elapsed := greatest(0, extract(epoch from (now() - v_wallet.last_generation_at)));
  v_wallet.accrued_leaves := least(
    v_species.passive_cap_leaves::numeric,
    v_wallet.accrued_leaves + (v_elapsed / 86400) * v_species.passive_leaves_per_day
  );
  update public.plant_passive_wallet set
    accrued_leaves = v_wallet.accrued_leaves,
    last_generation_at = now(),
    updated_at = now()
  where user_plant_id = v_plant.id
  returning * into v_wallet;

  return jsonb_build_object(
    'plant_id', v_plant.id,
    'species', v_species.slug,
    'pot', v_pot.slug,
    'growth_day', v_plant.growth_day,
    'total_water_ml', v_plant.total_water_ml,
    'planted_at', v_plant.planted_at,
    'today', jsonb_build_object(
      'day_key', p_day_key,
      'water_ml', v_daily.water_ml,
      'goal_ml', v_settings.daily_water_goal_ml,
      'percent', least(1, v_daily.water_ml::numeric / v_settings.daily_water_goal_ml),
      'growth_awarded', v_daily.growth_awarded
    ),
    'passive', jsonb_build_object(
      'accrued_leaves', floor(v_wallet.accrued_leaves),
      'cap', v_species.passive_cap_leaves,
      'claimable', floor(v_wallet.accrued_leaves) > 0,
      'last_generation_at', v_wallet.last_generation_at
    )
  );
end;
$$;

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
     and v_daily.water_ml >= pg_catalog.ceil(v_settings.daily_water_goal_ml * 0.8)
     and v_plant.growth_day < 30 then
    v_growth := true;
    v_daily.growth_awarded := true;
    v_plant.growth_day := v_plant.growth_day + 1;
  end if;

  update public.plant_daily_progress set
    water_ml = v_daily.water_ml,
    growth_awarded = v_daily.growth_awarded,
    growth_awarded_at = case when v_growth then now() else growth_awarded_at end,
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

create or replace function public.claim_myplant_passive_atomic(
  p_user_id uuid,
  p_day_key date,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_home jsonb;
  v_existing public.plant_passive_claim_executions%rowtype;
  v_plant public.user_plants%rowtype;
  v_wallet public.plant_passive_wallet%rowtype;
  v_leaves integer;
  v_result jsonb;
  v_grant jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_existing from public.plant_passive_claim_executions
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return v_existing.result_snapshot || jsonb_build_object('status', 'already_claimed');
  end if;

  v_home := public.myplant_home_atomic(p_user_id, p_day_key);
  select * into v_plant from public.user_plants where user_id = p_user_id and equipped for update;
  select * into v_wallet from public.plant_passive_wallet where user_plant_id = v_plant.id for update;
  v_leaves := floor(v_wallet.accrued_leaves);

  if v_leaves > 0 then
    update public.plant_passive_wallet set
      accrued_leaves = accrued_leaves - v_leaves,
      updated_at = now()
    where user_plant_id = v_plant.id;
    v_grant := public.evolyn_apply_economy_delta(
      p_user_id, p_day_key, 0, 0, 0, v_leaves, 0, 0, null
    );
  end if;

  v_result := jsonb_build_object('status', 'claimed', 'leaves', v_leaves, 'grant', v_grant);
  insert into public.plant_passive_claim_executions (
    user_id, idempotency_key, user_plant_id, leaves_awarded, result_snapshot
  ) values (p_user_id, p_idempotency_key, v_plant.id, v_leaves, v_result);
  return v_result;
end;
$$;

revoke all on function public.myplant_home_atomic(uuid, date) from public, anon, authenticated;
revoke all on function public.water_myplant_atomic(uuid, date, integer, uuid) from public, anon, authenticated;
revoke all on function public.claim_myplant_passive_atomic(uuid, date, uuid) from public, anon, authenticated;
grant execute on function public.myplant_home_atomic(uuid, date) to service_role;
grant execute on function public.water_myplant_atomic(uuid, date, integer, uuid) to service_role;
grant execute on function public.claim_myplant_passive_atomic(uuid, date, uuid) to service_role;
