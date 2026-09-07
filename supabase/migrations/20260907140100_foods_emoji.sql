-- Emoji opcional em foods (catálogo global + user foods).
-- name permanece limpo; display resolve via coluna ou shared/nutrition/food-emoji.

alter table public.foods
  add column if not exists emoji text;

comment on column public.foods.emoji is
  'Emoji Unicode de apoio visual; name não inclui emoji.';

-- Popular catálogo global conhecido (idempotente).
update public.foods set emoji = '🍚' where source = 'global' and name_fold in ('arroz branco cozido', 'arroz integral cozido') and (emoji is null or emoji = '');
update public.foods set emoji = '🫘' where source = 'global' and name_fold in ('feijao carioca cozido', 'lentilha cozida', 'grao-de-bico cozido') and (emoji is null or emoji = '');
update public.foods set emoji = '🥚' where source = 'global' and name_fold = 'ovo cozido' and (emoji is null or emoji = '');
update public.foods set emoji = '🍗' where source = 'global' and name_fold = 'frango grelhado' and (emoji is null or emoji = '');
update public.foods set emoji = '🥩' where source = 'global' and name_fold = 'carne bovina magra grelhada' and (emoji is null or emoji = '');
update public.foods set emoji = '🐟' where source = 'global' and name_fold in ('peixe grelhado tilapia', 'atum em agua lata escorrida') and (emoji is null or emoji = '');
update public.foods set emoji = '🍞' where source = 'global' and name_fold in ('pao frances', 'pao integral', 'pao de forma integral') and (emoji is null or emoji = '');
update public.foods set emoji = '🥛' where source = 'global' and name_fold in ('leite integral', 'leite desnatado', 'leite em po integral') and (emoji is null or emoji = '');
update public.foods set emoji = '🥣' where source = 'global' and name_fold in ('iogurte natural', 'iogurte grego natural', 'aveia em flocos', 'granola') and (emoji is null or emoji = '');
update public.foods set emoji = '🧀' where source = 'global' and name_fold in ('queijo minas frescal', 'queijo mussarela', 'queijo cottage', 'requeijao light') and (emoji is null or emoji = '');
update public.foods set emoji = '🍌' where source = 'global' and name_fold = 'banana prata' and (emoji is null or emoji = '');
update public.foods set emoji = '🍎' where source = 'global' and name_fold = 'maca' and (emoji is null or emoji = '');
update public.foods set emoji = '🥭' where source = 'global' and name_fold = 'mamao papaia' and (emoji is null or emoji = '');
update public.foods set emoji = '🍊' where source = 'global' and name_fold = 'laranja' and (emoji is null or emoji = '');
update public.foods set emoji = '🍉' where source = 'global' and name_fold = 'melancia' and (emoji is null or emoji = '');
update public.foods set emoji = '🥔' where source = 'global' and name_fold in ('batata cozida', 'mandioca cozida') and (emoji is null or emoji = '');
update public.foods set emoji = '🍠' where source = 'global' and name_fold = 'batata-doce cozida' and (emoji is null or emoji = '');
update public.foods set emoji = '🍝' where source = 'global' and name_fold = 'macarrao cozido' and (emoji is null or emoji = '');
update public.foods set emoji = '🫓' where source = 'global' and name_fold = 'tapioca goma hidratada' and (emoji is null or emoji = '');
update public.foods set emoji = '☕' where source = 'global' and name_fold = 'cafe preto sem acucar' and (emoji is null or emoji = '');
update public.foods set emoji = '🫒' where source = 'global' and name_fold = 'azeite de oliva' and (emoji is null or emoji = '');
update public.foods set emoji = '🥑' where source = 'global' and name_fold = 'abacate' and (emoji is null or emoji = '');
update public.foods set emoji = '🥦' where source = 'global' and name_fold = 'brocolis cozido' and (emoji is null or emoji = '');
update public.foods set emoji = '🥬' where source = 'global' and name_fold in ('alface', 'espinafre refogado', 'couve refogada') and (emoji is null or emoji = '');
update public.foods set emoji = '🍅' where source = 'global' and name_fold = 'tomate' and (emoji is null or emoji = '');
update public.foods set emoji = '🥕' where source = 'global' and name_fold = 'cenoura crua' and (emoji is null or emoji = '');
update public.foods set emoji = '🥤' where source = 'global' and name_fold = 'whey protein scoop medio' and (emoji is null or emoji = '');
update public.foods set emoji = '🦃' where source = 'global' and name_fold = 'peito de peru' and (emoji is null or emoji = '');
update public.foods set emoji = '🧃' where source = 'global' and name_fold in ('suco de laranja natural', 'suco de uva integral') and (emoji is null or emoji = '');
update public.foods set emoji = '🥜' where source = 'global' and name_fold in ('amendoim torrado', 'pasta de amendoim', 'castanha de caju torrada') and (emoji is null or emoji = '');
update public.foods set emoji = '🍫' where source = 'global' and name_fold = 'chocolate 70%' and (emoji is null or emoji = '');
update public.foods set emoji = '🌽' where source = 'global' and name_fold = 'cuscuz de milho cozido' and (emoji is null or emoji = '');
update public.foods set emoji = '🍯' where source = 'global' and name_fold = 'mel' and (emoji is null or emoji = '');
update public.foods set emoji = '🌱' where source = 'global' and name_fold = 'gergelim' and (emoji is null or emoji = '');
update public.foods set emoji = '🟣' where source = 'global' and name_fold = 'beterraba cozida' and (emoji is null or emoji = '');
