-- Frutas BR comuns ainda ausentes do catálogo (estimados → verified=false).

insert into public.foods (
  source, name, name_fold, serving_description, serving_grams,
  calories, protein_g, carbs_g, fat_g, fiber_g, verified, emoji
)
select *
from (
  values
    ('global'::text, 'Manga Tommy'::text, 'manga tommy'::text, '1 unidade (200 g)'::text, 200::numeric, 120::numeric, 1.6::numeric, 30.0::numeric, 0.8::numeric, 3.2::numeric, false, '🥭'::text),
    ('global', 'Morango', 'morango', '1 xícara (144 g)', 144, 46, 1.0, 11.0, 0.4, 2.9, false, '🍓'),
    ('global', 'Uva roxa', 'uva roxa', '1 cacho pequeno (100 g)', 100, 69, 0.7, 18.0, 0.2, 0.9, false, '🍇'),
    ('global', 'Uva verde', 'uva verde', '1 cacho pequeno (100 g)', 100, 69, 0.7, 18.0, 0.2, 0.9, false, '🍇'),
    ('global', 'Cuscuz com ovo', 'cuscuz com ovo', '1 porção', 180, 250, 12.0, 28.0, 9.0, 2.0, false, '🌽'),
    ('global', 'Pão com ovo', 'pao com ovo', '1 unidade', 120, 220, 11.0, 22.0, 9.5, 1.5, false, '🍳'),
    ('global', 'Iogurte com frutas', 'iogurte com frutas', '1 pote (170 g)', 170, 150, 8.0, 22.0, 3.0, 1.0, false, '🥛')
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
