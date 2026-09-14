-- Nutrition gift: same reward pool as daily gift, independent claim row.
-- Relaxes leaves_awarded (=100), stores authoritative reward_payload, and
-- adds a 4-arg claim_nutrition_meal_reward_atomic overload (p_reward) so
-- grant + claim stay atomic for the new server.
--
-- Rollout: keep the legacy 3-arg overload (uuid, date, jsonb slots / fixed
-- 100 leaves) in place. Do NOT drop it here — old server builds still call
-- that signature until the new release is fully deployed. Remove the 3-arg
-- overload only in a future migration after the new app is live everywhere.

alter table public.nutrition_daily_meal_claims
  drop constraint if exists nutrition_daily_meal_claims_leaves_awarded_check;

alter table public.nutrition_daily_meal_claims
  add column if not exists reward_payload jsonb;

alter table public.nutrition_daily_meal_claims
  alter column leaves_awarded set default 0;

alter table public.nutrition_daily_meal_claims
  add constraint nutrition_daily_meal_claims_leaves_awarded_nonneg
  check (leaves_awarded >= 0);

comment on column public.nutrition_daily_meal_claims.reward_payload is
  'Authoritative gift payload (same schema as daily_reward_claims.reward_payload).';

-- New overload only (4 required args). No DEFAULT on p_slots_snapshot —
-- otherwise a 3-arg call would be ambiguous with the legacy overload.
create or replace function public.claim_nutrition_meal_reward_atomic(
  p_user_id uuid,
  p_day_key date,
  p_reward jsonb,
  p_slots_snapshot jsonb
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

  -- Validate + derive leaves before insert (no economy side-effects yet).
  v_type := p_reward->>'type';
  if v_type = 'xp' then
    v_amount := coalesce((p_reward->>'xp')::integer, 0);
    if v_amount not in (25, 35, 50) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type = 'leaves' then
    v_amount := coalesce((p_reward->>'leaves')::integer, 0);
    if not (
      v_amount between 10 and 30
      or (coalesce((p_reward->>'fallback')::boolean, false) and v_amount = 1000)
    ) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
    v_leaves := v_amount;
  elsif v_type = 'golden' then
    v_amount := coalesce((p_reward->>'golden')::integer, 0);
    if not (
      v_amount between 1 and 3
      or (coalesce((p_reward->>'fallback')::boolean, false) and v_amount = 100)
    ) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type = 'frozen' then
    if coalesce((p_reward->>'frozen')::integer, 0) <> 1 then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type in ('legendary_border', 'mythic_title', 'secret') then
    if nullif(trim(p_reward->>'cosmetic_id'), '') is null then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  else
    raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
  end if;

  -- Reserve the unique claim first. On conflict, return stored payload and
  -- do not grant (loser of the race). Winner continues and grants below;
  -- any failure rolls back insert + grant in the same transaction.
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
    v_leaves,
    coalesce(p_slots_snapshot, '[]'::jsonb),
    p_reward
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
      p_user_id, p_day_key, 0, 0, 0, 0, 0, 0, p_reward->>'cosmetic_id'
    );
  end if;

  return jsonb_build_object(
    'status', 'awarded',
    'reward', p_reward,
    'leaves', v_leaves,
    'claimed_at', v_existing.claimed_at,
    'slots_snapshot', v_existing.slots_snapshot,
    'grant', v_grant
  );
end;
$$;

-- Permissions: service_role only on both overloads (legacy 3-arg + new 4-arg).
revoke all on function public.claim_nutrition_meal_reward_atomic(uuid, date, jsonb)
  from public, anon, authenticated;
grant execute on function public.claim_nutrition_meal_reward_atomic(uuid, date, jsonb)
  to service_role;

revoke all on function public.claim_nutrition_meal_reward_atomic(uuid, date, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.claim_nutrition_meal_reward_atomic(uuid, date, jsonb, jsonb)
  to service_role;
