-- Colheita v2: só o dia de hoje (sem acumular), uma recompensa por vez
-- (Folhas OU Folhas douradas) e jackpot de 200 Folhas ou 20 douradas. Aditiva.

create or replace function public.claim_daily_harvest_v2(
  p_user_id uuid, p_leaves integer, p_golden integer, p_jackpot boolean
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
  if p_leaves is null or p_golden is null
    or p_leaves < 0 or p_golden < 0
    or (p_leaves > 0) = (p_golden > 0)
    or p_leaves > 200 or p_golden > 20 then
    raise exception using errcode = 'P0001', message = 'invalid_harvest_amount';
  end if;
  insert into public.daily_harvest_claims (user_id, day_key, leaves, golden, jackpot)
  values (p_user_id, v_today, p_leaves, p_golden, coalesce(p_jackpot, false))
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return jsonb_build_object('status', 'already_claimed');
  end if;
  return jsonb_build_object('status', 'claimed',
    'wallet', public.evolyn_wallet_grant(p_user_id, 0, p_leaves, p_golden, 0, null));
end;
$$;

revoke all on function public.claim_daily_harvest_v2(uuid, integer, integer, boolean) from public, anon, authenticated;
grant execute on function public.claim_daily_harvest_v2(uuid, integer, integer, boolean) to service_role;
