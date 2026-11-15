-- Presentes das missões diárias: um por missão concluída no dia (São Paulo).
-- Comum = 1 recompensa, Épico = 3, Lendário = 4; sorteio no servidor. Aditiva.

create table if not exists public.mission_gift_claims (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day_key date not null,
  quest_id text not null,
  tier text not null check (tier in ('comum', 'epico', 'lendario')),
  rewards jsonb not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, day_key, quest_id)
);

alter table public.mission_gift_claims enable row level security;
revoke all on table public.mission_gift_claims from public, anon, authenticated;
grant all on table public.mission_gift_claims to service_role;

create or replace function public.claim_mission_gift_atomic(
  p_user_id uuid, p_quest_id text, p_tier text, p_rewards jsonb, p_leaves integer, p_cosmetic_ids text[]
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inserted integer;
  v_stored jsonb;
  v_id text;
  v_max integer := case p_tier when 'comum' then 1 when 'epico' then 3 when 'lendario' then 4 else 0 end;
begin
  if v_max = 0
    or nullif(trim(coalesce(p_quest_id, '')), '') is null
    or p_rewards is null or jsonb_typeof(p_rewards) <> 'array'
    or jsonb_array_length(p_rewards) < 1 or jsonb_array_length(p_rewards) > v_max
    or p_leaves is null or p_leaves < 0 or p_leaves > 50000
    or coalesce(cardinality(p_cosmetic_ids), 0) > v_max then
    raise exception using errcode = 'P0001', message = 'invalid_mission_gift';
  end if;

  insert into public.mission_gift_claims (user_id, day_key, quest_id, tier, rewards)
  values (p_user_id, v_today, p_quest_id, p_tier, p_rewards)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    select rewards into v_stored from public.mission_gift_claims
    where user_id = p_user_id and day_key = v_today and quest_id = p_quest_id;
    return jsonb_build_object('status', 'already_claimed', 'rewards', v_stored);
  end if;

  if p_leaves > 0 then
    perform public.evolyn_wallet_grant(p_user_id, 0, p_leaves, 0, 0, null);
  end if;
  foreach v_id in array coalesce(p_cosmetic_ids, '{}'::text[]) loop
    perform public.evolyn_wallet_grant(p_user_id, 0, 0, 0, 0, v_id);
  end loop;
  return jsonb_build_object('status', 'claimed', 'rewards', p_rewards);
end;
$$;

revoke all on function public.claim_mission_gift_atomic(uuid, text, text, jsonb, integer, text[]) from public, anon, authenticated;
grant execute on function public.claim_mission_gift_atomic(uuid, text, text, jsonb, integer, text[]) to service_role;
