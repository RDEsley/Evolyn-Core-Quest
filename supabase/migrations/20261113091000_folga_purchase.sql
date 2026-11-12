-- Evolyn 1.0 — compra de Folga (item frozen_streak) com Folhas. Aditivo.
-- Estoque máximo de 2 Folgas; o preço vem do servidor (shared/economy/folga.ts).

create or replace function public.purchase_folga_atomic(p_user_id uuid, p_price integer, p_max integer default 2)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cos jsonb;
  v_inv jsonb;
  v_balance integer;
  v_current integer;
  v_items jsonb;
begin
  if p_price <= 0 or p_max <= 0 then
    raise exception using errcode = 'P0001', message = 'invalid_folga_purchase';
  end if;

  select coalesce(cosmeticos, '{}'::jsonb), coalesce(inventario, '{"itens":[]}'::jsonb)
  into v_cos, v_inv
  from public.profiles where id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'profile_missing');
  end if;

  select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
  into v_current
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' in ('frozen_streak', 'energy_drink');

  if v_current >= p_max then
    return jsonb_build_object('status', 'full', 'folgas', v_current);
  end if;

  v_balance := greatest(0, coalesce((v_cos->>'moedas')::integer, 0));
  if v_balance < p_price then
    return jsonb_build_object('status', 'insufficient', 'balance', v_balance, 'folgas', v_current);
  end if;

  select coalesce(jsonb_agg(item), '[]'::jsonb)
  into v_items
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' not in ('frozen_streak', 'energy_drink');
  v_items := v_items || jsonb_build_array(jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_current + 1));

  update public.profiles
  set cosmeticos = jsonb_set(v_cos, '{moedas}', to_jsonb(v_balance - p_price), true),
      inventario = jsonb_set(v_inv, '{itens}', v_items, true),
      updated_at = now()
  where id = p_user_id;

  return jsonb_build_object('status', 'purchased', 'folgas', v_current + 1, 'balance', v_balance - p_price);
end;
$$;

revoke all on function public.purchase_folga_atomic(uuid, integer, integer) from public, anon, authenticated;
