-- MyPlant custom phrase capacity and purchases are server-authoritative.
alter table public.user_plant_settings
  add column custom_phrase_capacity smallint not null default 5
    check (custom_phrase_capacity between 5 and 15);

alter table public.user_plant_settings
  drop constraint user_plant_settings_custom_phrases_check,
  add constraint user_plant_settings_custom_phrases_capacity_check
    check (
      case
        when jsonb_typeof(custom_phrases) = 'array'
          then jsonb_array_length(custom_phrases) <= custom_phrase_capacity
        else false
      end
    );

create table public.plant_phrase_slot_prices (
  slot smallint primary key check (slot between 6 and 15),
  currency text not null check (currency in ('leaves', 'golden_leaves')),
  amount integer not null check (amount > 0),
  updated_at timestamptz not null default now()
);

insert into public.plant_phrase_slot_prices (slot, currency, amount) values
  (6, 'leaves', 5000),
  (7, 'leaves', 7000),
  (8, 'leaves', 9000),
  (9, 'leaves', 11000),
  (10, 'leaves', 13000),
  (11, 'golden_leaves', 100),
  (12, 'golden_leaves', 100),
  (13, 'golden_leaves', 100),
  (14, 'golden_leaves', 100),
  (15, 'golden_leaves', 100)
on conflict (slot) do update set
  currency = excluded.currency,
  amount = excluded.amount,
  updated_at = now();

create table public.plant_phrase_slot_purchases (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  slot smallint not null check (slot between 6 and 15),
  currency text not null check (currency in ('leaves', 'golden_leaves')),
  amount integer not null check (amount > 0),
  result_snapshot jsonb not null,
  purchased_at timestamptz not null default now(),
  primary key (user_id, idempotency_key),
  unique (user_id, slot)
);

alter table public.plant_phrase_slot_prices enable row level security;
alter table public.plant_phrase_slot_purchases enable row level security;
revoke all on table public.plant_phrase_slot_prices, public.plant_phrase_slot_purchases
  from public, anon, authenticated;
grant all on table public.plant_phrase_slot_prices, public.plant_phrase_slot_purchases
  to service_role;

create or replace function public.purchase_myplant_phrase_slot_atomic(
  p_user_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.plant_phrase_slot_purchases%rowtype;
  v_profile public.profiles%rowtype;
  v_settings public.user_plant_settings%rowtype;
  v_currency text;
  v_amount integer;
  v_slot integer;
  v_balance integer;
  v_cosmeticos jsonb;
  v_result jsonb;
begin
  if p_user_id is null or p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'invalid_phrase_slot_purchase';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));

  select * into v_existing
  from public.plant_phrase_slot_purchases
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return v_existing.result_snapshot || jsonb_build_object('status', 'already_applied');
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  insert into public.user_plant_settings (user_id) values (p_user_id) on conflict do nothing;
  select * into v_settings from public.user_plant_settings where user_id = p_user_id for update;
  v_slot := v_settings.custom_phrase_capacity + 1;
  if v_slot > 15 then
    return jsonb_build_object('status', 'max_capacity', 'phrase_capacity', v_settings.custom_phrase_capacity);
  end if;

  select currency, amount into v_currency, v_amount
  from public.plant_phrase_slot_prices where slot = v_slot;
  if not found then
    raise exception using errcode = 'P0001', message = 'phrase_slot_price_missing';
  end if;

  if v_currency = 'leaves' then
    v_cosmeticos := coalesce(v_profile.cosmeticos, '{}'::jsonb);
    v_balance := greatest(0, coalesce((v_cosmeticos->>'moedas')::integer, 0));
  else
    v_balance := greatest(0, coalesce(v_profile.gems, 0));
  end if;
  if v_balance < v_amount then
    return jsonb_build_object(
      'status', 'insufficient_balance', 'slot', v_slot, 'currency', v_currency,
      'amount', v_amount, 'balance_after', v_balance,
      'phrase_capacity', v_settings.custom_phrase_capacity
    );
  end if;

  v_balance := v_balance - v_amount;
  if v_currency = 'leaves' then
    v_cosmeticos := pg_catalog.jsonb_set(v_cosmeticos, '{moedas}', pg_catalog.to_jsonb(v_balance), true);
    update public.profiles set cosmeticos = v_cosmeticos, updated_at = pg_catalog.now()
    where id = p_user_id;
  else
    update public.profiles set gems = v_balance, updated_at = pg_catalog.now()
    where id = p_user_id;
  end if;

  update public.user_plant_settings set
    custom_phrase_capacity = v_slot,
    updated_at = pg_catalog.now()
  where user_id = p_user_id returning * into v_settings;

  v_result := pg_catalog.jsonb_build_object(
    'status', 'purchased', 'slot', v_slot, 'currency', v_currency,
    'amount', v_amount, 'spent', v_amount, 'balance_after', v_balance,
    'phrase_capacity', v_settings.custom_phrase_capacity
  );
  insert into public.plant_phrase_slot_purchases (
    user_id, idempotency_key, slot, currency, amount, result_snapshot
  ) values (p_user_id, p_idempotency_key, v_slot, v_currency, v_amount, v_result);

  return v_result;
end;
$$;

revoke all on function public.purchase_myplant_phrase_slot_atomic(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.purchase_myplant_phrase_slot_atomic(uuid, uuid)
  to service_role;
