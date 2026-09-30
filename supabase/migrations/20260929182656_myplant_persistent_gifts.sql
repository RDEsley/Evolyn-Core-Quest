-- Persist MyPlant gifts as entitlements; only opening a gift credits the wallet.
-- Existing plant_growth_reward_claims already paid before this migration and stay immutable.

-- The app supports the configured cup sizes; the older table constraint still
-- allowed only 250 ml and would reject five valid settings during water logging.
alter table public.plant_water_logs
  drop constraint if exists plant_water_logs_amount_ml_check;
alter table public.plant_water_logs
  add constraint plant_water_logs_amount_ml_check
  check (amount_ml in (150, 200, 250, 300, 350, 500));

create table public.plant_gift_config (
  source_kind text primary key check (source_kind = 'watering'),
  chance_basis_points integer not null check (chance_basis_points between 0 and 10000),
  min_leaves integer not null check (min_leaves between 1 and 1000),
  max_leaves integer not null check (max_leaves between min_leaves and 1000),
  updated_at timestamptz not null default now()
);

insert into public.plant_gift_config (source_kind, chance_basis_points, min_leaves, max_leaves)
values ('watering', 100, 10, 30)
on conflict (source_kind) do nothing;

create table public.plant_gifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  user_plant_id uuid not null references public.user_plants (id) on delete cascade,
  source_kind text not null check (source_kind in ('growth', 'watering')),
  gift_kind text not null check (gift_kind in ('evolution', 'watering', 'mega')),
  source_key text not null,
  growth_reward_day integer references public.plant_growth_rewards (reward_day),
  reward_payload jsonb not null check (jsonb_typeof(reward_payload) = 'object'),
  create_idempotency_key uuid not null,
  create_receipt jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'claimed')),
  claim_idempotency_key uuid,
  claim_receipt jsonb,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  unique (user_id, create_idempotency_key),
  unique (user_plant_id, source_kind, source_key),
  check (
    (source_kind = 'growth' and growth_reward_day is not null and gift_kind in ('evolution', 'mega'))
    or (source_kind = 'watering' and growth_reward_day is null and gift_kind = 'watering')
  ),
  check (
    (status = 'pending' and claimed_at is null and claim_receipt is null)
    or (status = 'claimed' and claimed_at is not null and claim_receipt is not null)
  )
);

create unique index plant_gifts_claim_idempotency_idx
  on public.plant_gifts (user_id, claim_idempotency_key)
  where claim_idempotency_key is not null;
create index plant_gifts_pending_user_idx
  on public.plant_gifts (user_plant_id, created_at)
  where status = 'pending';

alter table public.plant_gift_config enable row level security;
alter table public.plant_gifts enable row level security;
revoke all on table public.plant_gift_config, public.plant_gifts from public, anon, authenticated;
grant all on table public.plant_gift_config, public.plant_gifts to service_role;

comment on table public.plant_gifts is
  'Persistent MyPlant reward entitlements. Wallet credit happens exactly once when a pending gift is claimed.';
comment on column public.plant_gifts.reward_payload is
  'Server-authored leaf amounts held as an entitlement until claim; never supplied by the client.';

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
  v_gift_config public.plant_gift_config%rowtype;
  v_growth boolean := false;
  v_gift_created boolean := false;
  v_leaf_reward integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  v_home := public.myplant_home_atomic(p_user_id, p_day_key);

  select * into v_settings from public.user_plant_settings where user_id = p_user_id for update;
  select * into v_existing from public.plant_water_logs
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.amount_ml <> p_amount_ml then
      raise exception using errcode = '23505', message = 'idempotency_key_reused_with_different_amount';
    end if;
    perform public.record_valid_daily_action_with_status(p_user_id, 'myplant_watered', pg_catalog.now());
    select exists (
      select 1 from public.plant_gifts
      where user_id = p_user_id
        and source_kind = 'watering'
        and source_key = p_idempotency_key::text
    ) into v_gift_created;
    return jsonb_build_object('status', 'already_applied', 'amount_ml', v_existing.amount_ml,
      'growth_advanced', v_existing.growth_advanced, 'gift_created', v_gift_created);
  end if;

  if p_amount_ml not in (150, 200, 250, 300, 350, 500)
     or p_amount_ml <> v_settings.cup_size_ml then
    raise exception using errcode = '22023', message = 'water_amount_must_match_configured_cup';
  end if;

  select * into v_plant from public.user_plants where user_id = p_user_id and equipped for update;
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
    growth_awarded_at = case when v_daily.growth_awarded and growth_awarded_at is null then pg_catalog.now() else growth_awarded_at end,
    updated_at = pg_catalog.now()
  where user_plant_id = v_plant.id and day_key = p_day_key;

  update public.user_plants set
    growth_day = v_plant.growth_day,
    total_water_ml = total_water_ml + p_amount_ml,
    last_watered_at = pg_catalog.now(),
    updated_at = pg_catalog.now()
  where id = v_plant.id;

  insert into public.plant_water_logs (
    user_id, user_plant_id, day_key, amount_ml, idempotency_key, growth_advanced
  ) values (p_user_id, v_plant.id, p_day_key, p_amount_ml, p_idempotency_key, v_growth);

  select * into v_gift_config from public.plant_gift_config where source_kind = 'watering';
  if v_gift_config.source_kind is not null
     and pg_catalog.floor(pg_catalog.random() * 10000)::integer < v_gift_config.chance_basis_points then
    v_leaf_reward := v_gift_config.min_leaves
      + pg_catalog.floor(pg_catalog.random() * (v_gift_config.max_leaves - v_gift_config.min_leaves + 1))::integer;
    insert into public.plant_gifts (
      user_id, user_plant_id, source_kind, gift_kind, source_key,
      reward_payload, create_idempotency_key
    ) values (
      p_user_id, v_plant.id, 'watering', 'watering', p_idempotency_key::text,
      jsonb_build_object('leaves', v_leaf_reward, 'golden_leaves', 0), p_idempotency_key
    ) on conflict (user_plant_id, source_kind, source_key) do nothing
    returning id is not null into v_gift_created;
    if not found then
      v_gift_created := false;
    end if;
  end if;

  perform public.record_valid_daily_action_with_status(p_user_id, 'myplant_watered', pg_catalog.now());

  return jsonb_build_object('status', 'watered', 'amount_ml', p_amount_ml,
    'growth_advanced', v_growth, 'gift_created', v_gift_created);
end;
$$;

create or replace function public.claim_myplant_growth_gift_atomic(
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
  v_claim public.plant_growth_reward_claims%rowtype;
  v_gift public.plant_gifts%rowtype;
  v_receipt jsonb;
  v_kind text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));

  select * into v_gift from public.plant_gifts
  where user_id = p_user_id and create_idempotency_key = p_idempotency_key;
  if found then
    if v_gift.source_kind <> 'growth' or v_gift.growth_reward_day <> p_reward_day then
      raise exception using errcode = '23505', message = 'idempotency_key_reused_for_different_gift';
    end if;
    return v_gift.create_receipt || jsonb_build_object('status', 'already_created');
  end if;

  select * into v_plant from public.user_plants
  where user_id = p_user_id and equipped for update;
  if not found then
    perform public.myplant_home_atomic(p_user_id, p_day_key);
    select * into v_plant from public.user_plants
    where user_id = p_user_id and equipped for update;
  end if;

  select * into v_reward from public.plant_growth_rewards where reward_day = p_reward_day;
  if not found then
    raise exception using errcode = 'P0001', message = 'myplant_reward_missing';
  end if;
  if p_reward_day > v_plant.growth_day then
    raise exception using errcode = 'P0001', message = 'myplant_reward_locked';
  end if;

  select * into v_claim from public.plant_growth_reward_claims
  where user_plant_id = v_plant.id and reward_day = p_reward_day;
  if found then
    if v_claim.reward_snapshot->>'status' = 'gift_pending' then
      select * into v_gift from public.plant_gifts
      where user_plant_id = v_plant.id and source_kind = 'growth' and source_key = p_reward_day::text;
      if not found then
        raise exception using errcode = 'P0001', message = 'myplant_growth_gift_missing';
      end if;
      return v_gift.create_receipt || jsonb_build_object('status', 'already_created');
    end if;
    return v_claim.reward_snapshot || jsonb_build_object('status', 'already_claimed');
  end if;

  v_kind := case when p_reward_day = 30 then 'mega' else 'evolution' end;
  insert into public.plant_gifts (
    user_id, user_plant_id, source_kind, gift_kind, source_key,
    growth_reward_day, reward_payload, create_idempotency_key
  ) values (
    p_user_id, v_plant.id, 'growth', v_kind, p_reward_day::text,
    p_reward_day,
    jsonb_build_object('leaves', v_reward.leaves, 'golden_leaves', v_reward.golden_leaves),
    p_idempotency_key
  ) returning * into v_gift;

  v_receipt := jsonb_build_object(
    'status', 'created',
    'gift', jsonb_build_object(
      'id', v_gift.id,
      'kind', v_gift.gift_kind,
      'source', v_gift.source_kind,
      'reward_day', v_gift.growth_reward_day,
      'created_at', v_gift.created_at
    )
  );
  update public.plant_gifts set create_receipt = v_receipt where id = v_gift.id;
  insert into public.plant_growth_reward_claims (
    user_id, user_plant_id, reward_day, idempotency_key, reward_snapshot
  ) values (
    p_user_id, v_plant.id, p_reward_day, p_idempotency_key,
    jsonb_build_object(
      'status', 'gift_pending',
      'gift_id', v_gift.id,
      'reward', jsonb_build_object('day', p_reward_day, 'leaves', v_reward.leaves, 'golden_leaves', v_reward.golden_leaves)
    )
  );

  return v_receipt;
end;
$$;

create or replace function public.claim_myplant_gift_atomic(
  p_user_id uuid,
  p_day_key date,
  p_gift_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gift public.plant_gifts%rowtype;
  v_leaves integer;
  v_golden integer;
  v_grant jsonb;
  v_receipt jsonb;
begin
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
     or (v_leaves = 0 and v_golden = 0) then
    raise exception using errcode = 'P0001', message = 'invalid_myplant_gift_reward';
  end if;

  v_grant := public.evolyn_apply_economy_delta(
    p_user_id, p_day_key, 0, 0, 0, v_leaves, v_golden, 0, null
  );
  v_receipt := jsonb_build_object(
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

revoke all on function public.water_myplant_atomic(uuid, date, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.water_myplant_atomic(uuid, date, integer, uuid) to service_role;
revoke all on function public.claim_myplant_growth_gift_atomic(uuid, date, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.claim_myplant_growth_gift_atomic(uuid, date, integer, uuid) to service_role;
revoke all on function public.claim_myplant_gift_atomic(uuid, date, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.claim_myplant_gift_atomic(uuid, date, uuid, uuid) to service_role;
