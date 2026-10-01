-- Saved workout presets start with one free slot; two more can be unlocked
-- for 1,000 golden leaves each. Keep capacity in its own column so JSON patch
-- writes for workout queues cannot accidentally overwrite the purchase.
alter table public.profiles
  add column saved_workout_slots smallint not null default 1
    check (saved_workout_slots between 1 and 3);

do $$
begin
  if exists (
    select 1
    from public.profiles
    where (
      dados_salvos ? 'treinos_salvos'
      and pg_catalog.jsonb_typeof(dados_salvos->'treinos_salvos') <> 'array'
    ) or (
      pg_catalog.jsonb_typeof(dados_salvos->'treinos_salvos') = 'array'
      and pg_catalog.jsonb_array_length(dados_salvos->'treinos_salvos') > 3
    )
  ) then
    raise exception using
      errcode = '23514',
      message = 'saved_workout_slot_migration_requires_review_for_existing_data';
  end if;
end;
$$;

update public.profiles
set saved_workout_slots =
    greatest(
      1,
      least(
        3,
        case
          when pg_catalog.jsonb_typeof(dados_salvos->'treinos_salvos') = 'array'
            then pg_catalog.jsonb_array_length(dados_salvos->'treinos_salvos')
          else 0
        end
      )
    );

create or replace function public.enforce_saved_workout_slot_capacity()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_workouts jsonb;
  v_saved_count integer;
begin
  v_workouts := coalesce(new.dados_salvos->'treinos_salvos', '[]'::jsonb);
  if pg_catalog.jsonb_typeof(v_workouts) <> 'array' then
    raise exception using errcode = '23514', message = 'invalid_saved_workout_list';
  end if;

  v_saved_count := pg_catalog.jsonb_array_length(v_workouts);
  if v_saved_count > new.saved_workout_slots then
    raise exception using errcode = '23514', message = 'saved_workout_slot_capacity_exceeded';
  end if;

  return new;
end;
$$;

create trigger enforce_saved_workout_slot_capacity
before insert or update of dados_salvos, saved_workout_slots on public.profiles
for each row execute function public.enforce_saved_workout_slot_capacity();

create table public.saved_workout_slot_purchases (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  slot smallint not null check (slot between 2 and 3),
  currency text not null check (currency = 'golden_leaves'),
  amount integer not null check (amount = 1000),
  result_snapshot jsonb not null,
  purchased_at timestamptz not null default now(),
  primary key (user_id, idempotency_key),
  unique (user_id, slot)
);

alter table public.saved_workout_slot_purchases enable row level security;
revoke all on table public.saved_workout_slot_purchases from public, anon, authenticated;
grant all on table public.saved_workout_slot_purchases to service_role;

create or replace function public.purchase_saved_workout_slot_atomic(
  p_user_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.saved_workout_slot_purchases%rowtype;
  v_profile public.profiles%rowtype;
  v_workouts jsonb;
  v_slot_count integer;
  v_saved_count integer;
  v_balance integer;
  v_result jsonb;
begin
  if p_user_id is null or p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'invalid_saved_workout_slot_purchase';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 8531));

  select * into v_existing
  from public.saved_workout_slot_purchases
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return v_existing.result_snapshot || pg_catalog.jsonb_build_object('status', 'already_applied');
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  v_workouts := coalesce(v_profile.dados_salvos->'treinos_salvos', '[]'::jsonb);
  v_saved_count := case
    when pg_catalog.jsonb_typeof(v_workouts) = 'array' then pg_catalog.jsonb_array_length(v_workouts)
    else 0
  end;
  v_slot_count := greatest(
    1,
    least(3, greatest(coalesce(v_profile.saved_workout_slots, 1), greatest(1, v_saved_count)))
  );

  if v_slot_count >= 3 or v_saved_count >= 3 then
    return pg_catalog.jsonb_build_object('status', 'max_capacity', 'workout_slots', v_slot_count);
  end if;

  v_balance := greatest(0, coalesce(v_profile.gems, 0));
  if v_balance < 1000 then
    return pg_catalog.jsonb_build_object(
      'status', 'insufficient_balance', 'amount', 1000,
      'currency', 'golden_leaves', 'balance_after', v_balance,
      'workout_slots', v_slot_count
    );
  end if;

  v_balance := v_balance - 1000;
  v_slot_count := v_slot_count + 1;
  update public.profiles set
    gems = v_balance,
    saved_workout_slots = v_slot_count,
    updated_at = pg_catalog.now()
  where id = p_user_id returning * into v_profile;

  v_result := pg_catalog.jsonb_build_object(
    'status', 'purchased',
    'slot', v_slot_count,
    'currency', 'golden_leaves',
    'amount', 1000,
    'balance_after', v_balance,
    'workout_slots', v_slot_count
  );
  insert into public.saved_workout_slot_purchases (
    user_id, idempotency_key, slot, currency, amount, result_snapshot
  ) values (p_user_id, p_idempotency_key, v_slot_count, 'golden_leaves', 1000, v_result);

  return v_result;
end;
$$;

revoke all on function public.purchase_saved_workout_slot_atomic(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.purchase_saved_workout_slot_atomic(uuid, uuid)
  to service_role;
