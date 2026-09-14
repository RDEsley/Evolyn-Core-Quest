-- Nutrição 2.0 — recompensa diária de refeições (100 Folhas) + catálogo BR ampliado.
-- Claim atômico UNIQUE(user_id, day_key); Folhas via evolyn_apply_economy_delta.
-- Alimentos novos: verified=false quando estimados (nunca fingir revisão).

create table if not exists public.nutrition_daily_meal_claims (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day_key date not null,
  claimed_at timestamptz not null default now(),
  leaves_awarded integer not null default 100 check (leaves_awarded = 100),
  slots_snapshot jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint nutrition_daily_meal_claims_pkey primary key (user_id, day_key)
);

create index if not exists nutrition_daily_meal_claims_day_idx
  on public.nutrition_daily_meal_claims (day_key desc);

alter table public.nutrition_daily_meal_claims enable row level security;
revoke all on table public.nutrition_daily_meal_claims from anon, authenticated, public;
grant all on table public.nutrition_daily_meal_claims to service_role;

create or replace function public.claim_nutrition_meal_reward_atomic(
  p_user_id uuid,
  p_day_key date,
  p_slots_snapshot jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.nutrition_daily_meal_claims%rowtype;
  v_grant jsonb;
  v_leaves integer := 100;
begin
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  select * into v_existing
  from public.nutrition_daily_meal_claims
  where user_id = p_user_id and day_key = p_day_key
  for update;

  if found then
    return jsonb_build_object(
      'status', 'already_claimed',
      'leaves', v_existing.leaves_awarded,
      'claimed_at', v_existing.claimed_at,
      'slots_snapshot', v_existing.slots_snapshot
    );
  end if;

  insert into public.nutrition_daily_meal_claims (
    user_id, day_key, claimed_at, leaves_awarded, slots_snapshot
  ) values (
    p_user_id, p_day_key, now(), v_leaves, coalesce(p_slots_snapshot, '[]'::jsonb)
  )
  on conflict (user_id, day_key) do nothing
  returning * into v_existing;

  if not found then
    select * into v_existing
    from public.nutrition_daily_meal_claims
    where user_id = p_user_id and day_key = p_day_key;
    return jsonb_build_object(
      'status', 'already_claimed',
      'leaves', v_existing.leaves_awarded,
      'claimed_at', v_existing.claimed_at,
      'slots_snapshot', v_existing.slots_snapshot
    );
  end if;

  v_grant := public.evolyn_apply_economy_delta(
    p_user_id, p_day_key, 0, 0, 0, v_leaves, 0, 0, null
  );

  return jsonb_build_object(
    'status', 'awarded',
    'leaves', v_leaves,
    'claimed_at', v_existing.claimed_at,
    'slots_snapshot', v_existing.slots_snapshot,
    'grant', v_grant
  );
end;
$$;

revoke all on function public.claim_nutrition_meal_reward_atomic(uuid, date, jsonb)
  from public, anon, authenticated;
grant execute on function public.claim_nutrition_meal_reward_atomic(uuid, date, jsonb)
  to service_role;

-- Catálogo: frutas BR + refeições práticas (estimados → verified=false).
insert into public.foods (
  source, name, name_fold, serving_description, serving_grams,
  calories, protein_g, carbs_g, fat_g, fiber_g, verified, emoji
)
select *
from (
  values
    ('global'::text, 'Açaí polpa sem açúcar'::text, 'acai polpa sem acucar'::text, '100 g'::text, 100::numeric, 58::numeric, 0.8::numeric, 6.2::numeric, 3.9::numeric, 2.0::numeric, false, '🫐'::text),
    ('global', 'Goiaba vermelha', 'goiaba vermelha', '1 unidade (150 g)', 150, 68, 1.1, 13.0, 0.7, 6.0, false, '🟢'),
    ('global', 'Maracujá', 'maracuja', '1 unidade polpa (50 g)', 50, 48, 1.1, 6.2, 2.1, 0.8, false, '🟡'),
    ('global', 'Pitaya', 'pitaya', '100 g', 100, 50, 1.2, 11.0, 0.4, 1.5, false, '🐉'),
    ('global', 'Caju', 'caju', '1 unidade (90 g)', 90, 43, 1.0, 10.0, 0.3, 1.7, false, '🥜'),
    ('global', 'Acerola', 'acerola', '1 xícara (100 g)', 100, 32, 0.9, 7.7, 0.2, 1.5, false, '🍒'),
    ('global', 'Jabuticaba', 'jabuticaba', '1 xícara (100 g)', 100, 58, 0.6, 15.0, 0.1, 2.3, false, '🟣'),
    ('global', 'Abacaxi', 'abacaxi', '1 fatia (100 g)', 100, 48, 0.5, 12.3, 0.1, 1.0, false, '🍍'),
    ('global', 'Mexerica / tangerina', 'mexerica tangerina', '1 unidade (100 g)', 100, 37, 0.8, 9.0, 0.2, 1.8, false, '🍊'),
    ('global', 'Pera', 'pera', '1 unidade (150 g)', 150, 57, 0.4, 15.0, 0.1, 3.0, false, '🍐'),
    ('global', 'Kiwi', 'kiwi', '1 unidade (90 g)', 90, 55, 1.0, 12.0, 0.5, 2.7, false, '🥝'),
    ('global', 'Mamão formosa', 'mamao formosa', '1 fatia (150 g)', 150, 54, 0.7, 13.5, 0.2, 2.2, false, '🧡'),
    ('global', 'Melão', 'melao', '1 fatia (100 g)', 100, 28, 0.6, 6.5, 0.1, 0.6, false, '🍈'),
    ('global', 'Coco fresco ralado', 'coco fresco ralado', '2 colheres (20 g)', 20, 71, 0.7, 3.0, 6.7, 1.8, false, '🥥'),
    ('global', 'Vitamina de banana com leite', 'vitamina de banana com leite', '1 copo (300 ml)', 300, 220, 9.0, 32.0, 6.5, 2.0, false, '🥤'),
    ('global', 'Mingau de aveia', 'mingau de aveia', '1 tigela (250 g)', 250, 210, 8.0, 32.0, 5.5, 3.5, false, '🥣'),
    ('global', 'Omelete simples (2 ovos)', 'omelete simples 2 ovos', '1 porção', 120, 180, 14.0, 1.5, 13.0, 0, false, '🍳'),
    ('global', 'Sanduíche natural de frango', 'sanduiche natural de frango', '1 unidade', 180, 280, 22.0, 28.0, 8.0, 3.0, false, '🥪'),
    ('global', 'Prato feito leve (arroz feijão frango salada)', 'prato feito leve arroz feijao frango salada', '1 prato', 450, 520, 38.0, 55.0, 12.0, 8.0, false, '🍽️'),
    ('global', 'Salada de frutas', 'salada de frutas', '1 tigela (200 g)', 200, 95, 1.2, 23.0, 0.4, 3.5, false, '🥗'),
    ('global', 'Tapioca com ovo', 'tapioca com ovo', '1 unidade', 120, 210, 10.0, 24.0, 8.0, 1.0, false, '🫓'),
    ('global', 'Iogurte com granola e banana', 'iogurte com granola e banana', '1 pote', 220, 260, 12.0, 38.0, 6.0, 3.0, false, '🥣'),
    ('global', 'Sopa de legumes', 'sopa de legumes', '1 concha (250 ml)', 250, 90, 3.5, 14.0, 2.0, 3.5, false, '🍲'),
    ('global', 'Wrap de frango e salada', 'wrap de frango e salada', '1 unidade', 220, 340, 28.0, 32.0, 10.0, 4.0, false, '🌯')
) as v(
  source, name, name_fold, serving_description, serving_grams,
  calories, protein_g, carbs_g, fat_g, fiber_g, verified, emoji
)
where not exists (
  select 1
  from public.foods f
  where f.source = 'global'
    and f.name_fold = v.name_fold
    and f.archived_at is null
);

-- Receitas práticas globais (macros vêm dos itens; verified=false = estimado).
insert into public.nutrition_recipes (
  source, name, description, servings, prep_minutes, difficulty,
  meal_types, tags, instructions, verified
)
select
  'global',
  'Vitamina tropical rápida',
  'Banana + aveia + leite — reforço prático (valores estimados nos alimentos).',
  1,
  5,
  'easy',
  array['breakfast','snack']::text[],
  array['pratico','rapido']::text[],
  '["Bata banana, aveia e leite até ficar homogêneo.","Sirva imediatamente."]'::jsonb,
  false
where not exists (
  select 1 from public.nutrition_recipes r
  where r.source = 'global'
    and lower(r.name) = lower('Vitamina tropical rápida')
    and r.archived_at is null
);

insert into public.nutrition_recipes (
  source, name, description, servings, prep_minutes, difficulty,
  meal_types, tags, instructions, verified
)
select
  'global',
  'Prato feito Evolyn',
  'Arroz, feijão, proteína e salada — combinação do dia a dia BR.',
  1,
  25,
  'easy',
  array['lunch','dinner']::text[],
  array['pratico','almoco']::text[],
  '["Monte o prato com arroz e feijão.","Adicione proteína grelhada e salada."]'::jsonb,
  false
where not exists (
  select 1 from public.nutrition_recipes r
  where r.source = 'global'
    and lower(r.name) = lower('Prato feito Evolyn')
    and r.archived_at is null
);
