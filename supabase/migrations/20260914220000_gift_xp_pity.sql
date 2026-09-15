-- Gift XP pity (global, server-authoritative) for RNG gift rolls.
-- Storage on profiles; pick + update happens under existing profile FOR UPDATE
-- inside claim RPCs. Backward-compatible overloads kept for older servers.

alter table public.profiles
  add column if not exists gift_xp_pity_streak smallint not null default 0;

alter table public.profiles
  drop constraint if exists profiles_gift_xp_pity_streak_check;

alter table public.profiles
  add constraint profiles_gift_xp_pity_streak_check
  check (gift_xp_pity_streak >= 0 and gift_xp_pity_streak <= 4);

comment on column public.profiles.gift_xp_pity_streak is
  'Consecutive XP outcomes from RNG gifts (0..4). At 4, next RNG gift must be non-XP.';

-- Assumes caller already locked profiles row with FOR UPDATE.
create or replace function public.evolyn_pick_gift_reward_with_pity(
  p_user_id uuid,
  p_candidate jsonb,
  p_non_xp jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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

revoke all on function public.evolyn_pick_gift_reward_with_pity(uuid, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.evolyn_pick_gift_reward_with_pity(uuid, jsonb, jsonb)
  to service_role;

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
    or coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0) < 250 then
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

-- Nutrition gift: 5-arg overload with non-XP alternate.
create or replace function public.claim_nutrition_meal_reward_atomic(
  p_user_id uuid,
  p_day_key date,
  p_reward jsonb,
  p_slots_snapshot jsonb,
  p_reward_non_xp jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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

revoke all on function public.claim_nutrition_meal_reward_atomic(uuid, date, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.claim_nutrition_meal_reward_atomic(uuid, date, jsonb, jsonb, jsonb)
  to service_role;
