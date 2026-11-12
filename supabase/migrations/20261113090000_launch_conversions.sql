-- Evolyn 1.0 — conversões de lançamento (aditivo).
-- Só cria a tabela de recibos e as funções. NADA roda sozinho: o mantenedor executa
-- `select public.evolyn_apply_launch_conversions_all();` no lançamento.
--
-- Por conta, uma única vez (recibo em launch_conversions):
--   1. Frozen Streak vira Folga: 7 Frozen = 1 Folga, no máximo 2 Folgas;
--      cada Frozen que sobrar vira 25 Folhas.
--   2. Banners e pacotes de som comprados com Folhas são reembolsados pelo preço da loja.
--      Os itens continuam desbloqueados (os sons seguem valendo como toque de aviso).

create table if not exists public.launch_conversions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  frozen_before integer not null,
  folgas_after integer not null,
  refund_leaves integer not null,
  details jsonb not null default '{}'::jsonb,
  applied_at timestamptz not null default now()
);

alter table public.launch_conversions enable row level security;
revoke all on public.launch_conversions from anon, authenticated;

create or replace function public.evolyn_apply_launch_conversion(p_user_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cos jsonb;
  v_inv jsonb;
  v_frozen integer;
  v_folgas integer;
  v_leftover_leaves integer;
  v_refund integer;
  v_refunded jsonb;
  v_items jsonb;
  v_total integer;
  -- Preços em Folhas dos itens pagos retirados (shared/cosmetics.ts no momento do lançamento).
  v_prices constant jsonb := jsonb_build_object(
    'som_pop', 1, 'som_retro', 3, 'som_pixel', 6, 'som_metal', 6, 'som_epico', 9,
    'som_bolha', 2, 'som_treino', 4, 'som_boss', 7, 'som_noturno', 7, 'som_vitoria', 10,
    'fundo_aurora', 120, 'fundo_vulcao', 200, 'fundo_galaxia', 743, 'fundo_dojo', 140,
    'fundo_floresta', 155, 'fundo_praia', 85, 'fundo_templo', 210, 'fundo_neon', 245,
    'fundo_oceano', 150, 'fundo_ceu', 90, 'fundo_montanhas', 160, 'fundo_nevasca', 220
  );
begin
  if exists (select 1 from public.launch_conversions where user_id = p_user_id) then
    return jsonb_build_object('status', 'already_applied');
  end if;

  select coalesce(cosmeticos, '{}'::jsonb), coalesce(inventario, '{"itens":[]}'::jsonb)
  into v_cos, v_inv
  from public.profiles where id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'profile_missing');
  end if;

  select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
  into v_frozen
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' in ('frozen_streak', 'energy_drink');

  v_folgas := least(2, v_frozen / 7);
  v_leftover_leaves := (v_frozen - v_folgas * 7) * 25;

  select coalesce(jsonb_agg(owned.id), '[]'::jsonb), coalesce(sum((v_prices->>owned.id)::integer), 0)
  into v_refunded, v_refund
  from (
    select distinct value as id
    from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb))
  ) owned
  where v_prices ? owned.id;

  -- Inventário: troca Frozen/energy_drink por uma linha frozen_streak com as Folgas.
  select coalesce(jsonb_agg(item), '[]'::jsonb)
  into v_items
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' not in ('frozen_streak', 'energy_drink');
  if v_folgas > 0 then
    v_items := v_items || jsonb_build_array(jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_folgas));
  end if;

  v_total := v_leftover_leaves + v_refund;
  if v_total > 0 then
    v_cos := jsonb_set(v_cos, '{moedas}',
      to_jsonb(greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + v_total), true);
  end if;

  update public.profiles
  set cosmeticos = v_cos,
      inventario = jsonb_set(v_inv, '{itens}', v_items, true),
      updated_at = now()
  where id = p_user_id;

  insert into public.launch_conversions (user_id, frozen_before, folgas_after, refund_leaves, details)
  values (p_user_id, v_frozen, v_folgas, v_total,
    jsonb_build_object('frozen_leftover_leaves', v_leftover_leaves, 'refund_items', v_refunded, 'refund_items_leaves', v_refund));

  return jsonb_build_object('status', 'applied', 'frozen_before', v_frozen, 'folgas', v_folgas,
    'leaves', v_total, 'refunded_items', v_refunded);
end;
$$;

create or replace function public.evolyn_apply_launch_conversions_all()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_applied integer := 0;
  v_skipped integer := 0;
  v_result jsonb;
begin
  for v_id in select id from public.profiles order by id loop
    v_result := public.evolyn_apply_launch_conversion(v_id);
    if v_result->>'status' = 'applied' then v_applied := v_applied + 1; else v_skipped := v_skipped + 1; end if;
  end loop;
  return jsonb_build_object('applied', v_applied, 'skipped', v_skipped);
end;
$$;

revoke all on function public.evolyn_apply_launch_conversion(uuid) from public, anon, authenticated;
revoke all on function public.evolyn_apply_launch_conversions_all() from public, anon, authenticated;
