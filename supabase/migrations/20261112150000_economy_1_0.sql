-- Economia 1.0: colheita diária, metas do dia com presente, missões com Folhas,
-- códigos para todos e proteção da sequência semanal (Folga). Aditiva.

create table if not exists public.daily_harvest_claims (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day_key date not null,
  leaves integer not null check (leaves >= 0),
  golden integer not null default 0 check (golden >= 0),
  jackpot boolean not null default false,
  claimed_at timestamptz not null default now(),
  primary key (user_id, day_key)
);

create table if not exists public.daily_goal_claims (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day_key date not null,
  goal text not null check (goal in ('rotina', 'treino', 'alimentacao')),
  reward jsonb not null default '{}'::jsonb,
  claimed_at timestamptz not null default now(),
  primary key (user_id, day_key, goal)
);

create table if not exists public.reward_codes (
  code text primary key check (code ~ '^[a-z0-9]{3,32}$'),
  leaves integer not null default 0 check (leaves >= 0),
  golden integer not null default 0 check (golden >= 0),
  xp integer not null default 0 check (xp >= 0),
  frozen integer not null default 0 check (frozen >= 0),
  cosmetic_id text,
  max_uses integer check (max_uses is null or max_uses > 0),
  uses integer not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.reward_code_redemptions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  code text not null references public.reward_codes (code) on delete cascade,
  redeemed_at timestamptz not null default now(),
  primary key (user_id, code)
);

do $$
declare t text;
begin
  foreach t in array array['daily_harvest_claims', 'daily_goal_claims', 'reward_codes', 'reward_code_redemptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

-- Crédito único de economia 1.0: XP sem conversão automática em Folhas.
-- O marcador antigo de blocos acompanha o XP para o conversor legado nunca pagar retroativo.
create or replace function public.evolyn_wallet_grant(
  p_user_id uuid,
  p_xp integer default 0,
  p_leaves integer default 0,
  p_golden integer default 0,
  p_frozen integer default 0,
  p_cosmetic_id text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gam jsonb;
  v_cos jsonb;
  v_inv jsonb;
  v_gems integer;
  v_xp bigint;
  v_frozen_current integer;
  v_frozen_next integer;
  v_items jsonb;
begin
  if least(p_xp, p_leaves, p_golden, p_frozen) < 0 then
    raise exception using errcode = 'P0001', message = 'invalid_wallet_grant';
  end if;
  select coalesce(gamificacao, '{}'::jsonb), coalesce(cosmeticos, '{}'::jsonb),
    coalesce(inventario, '{"itens":[]}'::jsonb), greatest(0, coalesce(gems, 0))
  into v_gam, v_cos, v_inv, v_gems
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;

  v_xp := greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0)) + p_xp;
  v_gam := jsonb_set(v_gam, '{nivel_xp}', to_jsonb(v_xp), true);
  v_cos := jsonb_set(v_cos, '{moedas_xp_blocos}',
    to_jsonb(greatest(coalesce((v_cos->>'moedas_xp_blocos')::integer, 0), floor(v_xp / 10.0)::integer)), true);
  if p_leaves > 0 then
    v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + p_leaves), true);
    v_cos := jsonb_set(v_cos, '{moedas_total_ganhas}',
      to_jsonb(greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::integer, 0)) + p_leaves), true);
  end if;
  if nullif(trim(coalesce(p_cosmetic_id, '')), '') is not null and not exists (
    select 1 from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id) where owned.id = p_cosmetic_id
  ) then
    v_cos := jsonb_set(v_cos, '{desbloqueados}', coalesce(v_cos->'desbloqueados', '[]'::jsonb) || to_jsonb(p_cosmetic_id), true);
  end if;
  if p_frozen > 0 then
    select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0) into v_frozen_current
    from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
    where item->>'item_id' in ('frozen_streak', 'energy_drink');
    v_frozen_next := least(99, v_frozen_current + p_frozen);
    select coalesce(jsonb_agg(item), '[]'::jsonb) into v_items
    from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
    where item->>'item_id' not in ('frozen_streak', 'energy_drink');
    v_inv := jsonb_set(v_inv, '{itens}', v_items || jsonb_build_array(jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_frozen_next)), true);
  end if;

  update public.profiles
  set gamificacao = v_gam, cosmeticos = v_cos, inventario = v_inv, gems = v_gems + p_golden, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object('nivel_xp', v_xp, 'leaves', (v_cos->>'moedas')::integer, 'golden', v_gems + p_golden);
end;
$$;

create or replace function public.claim_daily_harvest_atomic(
  p_user_id uuid, p_day_key date, p_leaves integer, p_golden integer, p_jackpot boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inserted integer;
begin
  if p_day_key > v_today or p_day_key < v_today - 2 then
    raise exception using errcode = 'P0001', message = 'invalid_harvest_day';
  end if;
  if p_leaves < 99 or p_leaves > 500 or p_golden < 0 or p_golden > 10 then
    raise exception using errcode = 'P0001', message = 'invalid_harvest_amount';
  end if;
  insert into public.daily_harvest_claims (user_id, day_key, leaves, golden, jackpot)
  values (p_user_id, p_day_key, p_leaves, p_golden, coalesce(p_jackpot, false))
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return jsonb_build_object('status', 'already_claimed');
  end if;
  return jsonb_build_object('status', 'claimed',
    'wallet', public.evolyn_wallet_grant(p_user_id, 0, p_leaves, p_golden, 0, null));
end;
$$;

create or replace function public.claim_daily_goal_atomic(
  p_user_id uuid, p_day_key date, p_goal text, p_reward jsonb,
  p_xp integer, p_leaves integer, p_golden integer, p_frozen integer, p_cosmetic_id text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inserted integer;
  v_existing jsonb;
begin
  if p_day_key > v_today or p_day_key < v_today - 1 then
    raise exception using errcode = 'P0001', message = 'invalid_goal_day';
  end if;
  insert into public.daily_goal_claims (user_id, day_key, goal, reward)
  values (p_user_id, p_day_key, p_goal, coalesce(p_reward, '{}'::jsonb))
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    select reward into v_existing from public.daily_goal_claims
    where user_id = p_user_id and day_key = p_day_key and goal = p_goal;
    return jsonb_build_object('status', 'already_claimed', 'reward', v_existing);
  end if;
  return jsonb_build_object('status', 'claimed', 'reward', p_reward,
    'wallet', public.evolyn_wallet_grant(p_user_id, greatest(0, p_xp), greatest(0, p_leaves),
      greatest(0, p_golden), greatest(0, p_frozen), p_cosmetic_id));
end;
$$;

create or replace function public.claim_quest_reward_v2(
  p_user_id uuid, p_quest_id text, p_period_key text, p_xp integer, p_leaves integer, p_golden integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  rec public.quest_claims%rowtype;
begin
  insert into public.quest_claims (user_id, quest_id, period_key, xp_awarded)
  values (p_user_id, p_quest_id, p_period_key, greatest(0, p_xp))
  on conflict (user_id, quest_id, period_key) do nothing;
  select * into rec from public.quest_claims
  where user_id = p_user_id and quest_id = p_quest_id and period_key = p_period_key for update;
  if rec.rewarded_at is not null then
    return jsonb_build_object('status', 'already_rewarded');
  end if;
  update public.quest_claims set rewarded_at = now(), xp_awarded = greatest(0, p_xp)
  where user_id = p_user_id and quest_id = p_quest_id and period_key = p_period_key;
  return jsonb_build_object('status', 'awarded',
    'wallet', public.evolyn_wallet_grant(p_user_id, greatest(0, p_xp), greatest(0, p_leaves), greatest(0, p_golden), 0, null));
end;
$$;

create or replace function public.redeem_reward_code_atomic(p_user_id uuid, p_code text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_code public.reward_codes%rowtype;
  v_inserted integer;
begin
  select * into v_code from public.reward_codes where code = lower(trim(p_code)) for update;
  if not found or not v_code.active or (v_code.expires_at is not null and v_code.expires_at < now())
    or (v_code.max_uses is not null and v_code.uses >= v_code.max_uses) then
    return jsonb_build_object('status', 'invalid');
  end if;
  insert into public.reward_code_redemptions (user_id, code) values (p_user_id, v_code.code)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return jsonb_build_object('status', 'already_redeemed');
  end if;
  update public.reward_codes set uses = uses + 1 where code = v_code.code;
  return jsonb_build_object('status', 'redeemed',
    'reward', jsonb_build_object('leaves', v_code.leaves, 'golden', v_code.golden, 'xp', v_code.xp,
      'frozen', v_code.frozen, 'cosmetic_id', v_code.cosmetic_id),
    'wallet', public.evolyn_wallet_grant(p_user_id, v_code.xp, v_code.leaves, v_code.golden, v_code.frozen, v_code.cosmetic_id));
end;
$$;

-- Folga: cada semana sem a meta consome uma Folga (item frozen_streak), só se houver para todas.
create or replace function public.apply_weekly_streak_protection_atomic(p_user_id uuid, p_week_keys text[])
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gam jsonb;
  v_inv jsonb;
  v_items jsonb;
  v_have integer;
  v_protected jsonb;
  v_new text[];
begin
  select coalesce(gamificacao, '{}'::jsonb), coalesce(inventario, '{"itens":[]}'::jsonb)
  into v_gam, v_inv from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  v_protected := coalesce(v_gam->'semanas_protegidas', '[]'::jsonb);
  select coalesce(array_agg(k), '{}') into v_new from unnest(coalesce(p_week_keys, '{}')) k
  where not v_protected ? k;
  if cardinality(v_new) = 0 then
    return jsonb_build_object('status', 'none', 'protected', v_protected);
  end if;
  select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0) into v_have
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' in ('frozen_streak', 'energy_drink');
  if v_have < cardinality(v_new) then
    return jsonb_build_object('status', 'insufficient', 'protected', v_protected);
  end if;
  select coalesce(jsonb_agg(item), '[]'::jsonb) into v_items
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' not in ('frozen_streak', 'energy_drink');
  if v_have - cardinality(v_new) > 0 then
    v_items := v_items || jsonb_build_array(jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_have - cardinality(v_new)));
  end if;
  v_protected := v_protected || to_jsonb(v_new);
  update public.profiles
  set gamificacao = jsonb_set(v_gam, '{semanas_protegidas}', v_protected, true),
      inventario = jsonb_set(v_inv, '{itens}', v_items, true), updated_at = now()
  where id = p_user_id;
  return jsonb_build_object('status', 'protected', 'protected', v_protected, 'consumed', cardinality(v_new));
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'evolyn_wallet_grant(uuid, integer, integer, integer, integer, text)',
    'claim_daily_harvest_atomic(uuid, date, integer, integer, boolean)',
    'claim_daily_goal_atomic(uuid, date, text, jsonb, integer, integer, integer, integer, text)',
    'claim_quest_reward_v2(uuid, text, text, integer, integer, integer)',
    'redeem_reward_code_atomic(uuid, text)',
    'apply_weekly_streak_protection_atomic(uuid, text[])'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
