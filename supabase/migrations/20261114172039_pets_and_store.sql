-- Evolyn 0.10 — pets comprados com Folhas ou Folhas douradas, e troca de douradas por Folhas.
-- Aditivo. Preços e pacotes vêm do servidor (shared/pets.ts e shared/economy/store.ts);
-- as funções só garantem saldo, posse e atomicidade.

create or replace function public.purchase_pet_atomic(
  p_user_id uuid,
  p_unlock_key text,
  p_currency text,
  p_price integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cos jsonb;
  v_gems integer;
  v_leaves integer;
begin
  if p_price <= 0 or p_currency not in ('leaves', 'golden') or p_unlock_key !~ '^pet_[a-z]+$' then
    raise exception using errcode = 'P0001', message = 'invalid_pet_purchase';
  end if;

  select coalesce(cosmeticos, '{}'::jsonb), greatest(0, coalesce(gems, 0))
  into v_cos, v_gems
  from public.profiles where id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'profile_missing');
  end if;

  if exists (
    select 1 from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id)
    where owned.id = p_unlock_key
  ) then
    return jsonb_build_object('status', 'already_owned');
  end if;

  v_leaves := greatest(0, coalesce((v_cos->>'moedas')::integer, 0));
  if p_currency = 'leaves' then
    if v_leaves < p_price then
      return jsonb_build_object('status', 'insufficient', 'balance', v_leaves);
    end if;
    v_leaves := v_leaves - p_price;
    v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_leaves), true);
  else
    if v_gems < p_price then
      return jsonb_build_object('status', 'insufficient', 'balance', v_gems);
    end if;
    v_gems := v_gems - p_price;
  end if;

  v_cos := jsonb_set(v_cos, '{desbloqueados}', coalesce(v_cos->'desbloqueados', '[]'::jsonb) || to_jsonb(p_unlock_key), true);

  update public.profiles
  set cosmeticos = v_cos, gems = v_gems, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object('status', 'purchased', 'leaves', v_leaves, 'golden', v_gems);
end;
$$;

create or replace function public.exchange_golden_leaves_atomic(
  p_user_id uuid,
  p_golden integer,
  p_leaves integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cos jsonb;
  v_gems integer;
  v_leaves integer;
begin
  if p_golden <= 0 or p_leaves <= 0 then
    raise exception using errcode = 'P0001', message = 'invalid_exchange';
  end if;

  select coalesce(cosmeticos, '{}'::jsonb), greatest(0, coalesce(gems, 0))
  into v_cos, v_gems
  from public.profiles where id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'profile_missing');
  end if;
  if v_gems < p_golden then
    return jsonb_build_object('status', 'insufficient', 'golden', v_gems);
  end if;

  v_leaves := greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + p_leaves;
  v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_leaves), true);
  v_cos := jsonb_set(v_cos, '{moedas_total_ganhas}',
    to_jsonb(greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::integer, 0)) + p_leaves), true);

  update public.profiles
  set cosmeticos = v_cos, gems = v_gems - p_golden, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object('status', 'exchanged', 'leaves', v_leaves, 'golden', v_gems - p_golden);
end;
$$;

revoke all on function public.purchase_pet_atomic(uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.exchange_golden_leaves_atomic(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.purchase_pet_atomic(uuid, text, text, integer) to service_role;
grant execute on function public.exchange_golden_leaves_atomic(uuid, integer, integer) to service_role;
