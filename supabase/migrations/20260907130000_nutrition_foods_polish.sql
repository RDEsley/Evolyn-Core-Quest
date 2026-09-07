-- Alimentos BR curados faltantes (Melancia, Pasta de amendoim, Leite em pó,
-- Suco de uva integral, Gergelim). Granola, Leite integral e Cuscuz já existem.
-- Valores aproximados TACO / referências BR por porção típica. Idempotente por name_fold.

insert into public.foods (
  source, name, name_fold, serving_description, serving_grams,
  calories, protein_g, carbs_g, fat_g, fiber_g, verified
)
select *
from (
  values
    (
      'global'::text, 'Melancia'::text, 'melancia'::text,
      '1 fatia (150 g)'::text, 150::numeric, 50::numeric, 1.4::numeric, 12.2::numeric, 0.2::numeric, 0.2::numeric, true
    ),
    (
      'global', 'Pasta de amendoim', 'pasta de amendoim',
      '1 colher de sopa (15 g)', 15, 88, 3.8, 3.0, 7.5, 1.0, true
    ),
    (
      'global', 'Leite em pó integral', 'leite em po integral',
      '2 colheres (20 g)', 20, 99, 5.2, 7.7, 5.3, 0, true
    ),
    (
      'global', 'Suco de uva integral', 'suco de uva integral',
      '1 copo (200 ml)', 200, 120, 0.6, 29.0, 0.2, 0.2, true
    ),
    (
      'global', 'Gergelim', 'gergelim',
      '1 colher de sopa (10 g)', 10, 57, 1.8, 2.3, 5.0, 1.2, true
    )
) as v(
  source, name, name_fold, serving_description, serving_grams,
  calories, protein_g, carbs_g, fat_g, fiber_g, verified
)
where not exists (
  select 1
  from public.foods f
  where f.source = 'global'
    and f.name_fold = v.name_fold
    and f.archived_at is null
);
