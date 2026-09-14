-- Receitas práticas BR (5–15 min) — macros só via nutrition_recipe_items → foods.
-- Idempotente: não recria receita global existente pelo nome.

-- Production recorded this version as a no-op after an idempotent seed; keep the full SQL for fresh databases.
do $$
declare
  v_recipe_id uuid;
  v_a uuid;
  v_b uuid;
  v_c uuid;
  v_d uuid;
  v_e uuid;
  v_f uuid;
begin
  -- Itens faltantes em receitas globais sem ingredientes (seed anterior).
  select id into v_recipe_id from public.nutrition_recipes
  where source = 'global' and lower(name) = lower('Vitamina tropical rápida') and archived_at is null
  limit 1;
  if v_recipe_id is not null and not exists (
    select 1 from public.nutrition_recipe_items where recipe_id = v_recipe_id
  ) then
    insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position)
    select v_recipe_id, id, qty, pos from (
      (select id, 1::numeric qty, 0 pos from public.foods where source = 'global' and name_fold = 'banana prata' and archived_at is null limit 1)
      union all
      (select id, 1::numeric, 1 from public.foods where source = 'global' and name_fold = 'aveia em flocos' and archived_at is null limit 1)
      union all
      (select id, 1::numeric, 2 from public.foods where source = 'global' and name_fold = 'leite integral' and archived_at is null limit 1)
    ) seed_rows where id is not null;
  end if;

  select id into v_recipe_id from public.nutrition_recipes
  where source = 'global' and lower(name) = lower('Prato feito Evolyn') and archived_at is null
  limit 1;
  if v_recipe_id is not null and not exists (
    select 1 from public.nutrition_recipe_items where recipe_id = v_recipe_id
  ) then
    insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position)
    select v_recipe_id, id, qty, pos from (
      (select id, 3::numeric qty, 0 pos from public.foods where source = 'global' and name_fold = 'arroz branco cozido' and archived_at is null limit 1)
      union all (select id, 1::numeric, 1 from public.foods where source = 'global' and name_fold = 'feijao carioca cozido' and archived_at is null limit 1)
      union all (select id, 1::numeric, 2 from public.foods where source = 'global' and name_fold = 'frango grelhado' and archived_at is null limit 1)
      union all (select id, 1::numeric, 3 from public.foods where source = 'global' and name_fold = 'alface' and archived_at is null limit 1)
      union all (select id, 0.5::numeric, 4 from public.foods where source = 'global' and name_fold = 'tomate' and archived_at is null limit 1)
    ) seed_rows where id is not null;
  end if;

  -- 1 Ovos mexidos com pão francês
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Ovos mexidos com pão francês') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'ovo cozido' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'pao frances' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Ovos mexidos com pão francês', 'Café proteico em poucos minutos.', 1, 8, 'easy',
        array['breakfast']::text[], array['rapido','ovo'],
        '["Prepare os ovos mexidos ou use ovo cozido picado refogado.","Sirva com pão francês."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 2, 0), (v_recipe_id, v_b, 1, 1);
    end if;
  end if;

  -- 2 Banana aveia e pasta de amendoim
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Banana aveia e pasta de amendoim') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'banana prata' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'aveia em flocos' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'pasta de amendoim' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Banana aveia e pasta de amendoim', 'Pré-treino ou café sem fogão.', 1, 5, 'easy',
        array['breakfast','snack']::text[], array['rapido','sem_cozimento'],
        '["Amasse a banana, misture aveia e pasta de amendoim.","Coma na hora."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 0.5, 1), (v_recipe_id, v_c, 1, 2);
    end if;
  end if;

  -- 3 Sanduíche de ovo no pão
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Sanduíche de ovo no pão') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'pao de forma integral' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'ovo cozido' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Sanduíche de ovo no pão', 'Sanduíche clássico para sair correndo.', 1, 5, 'easy',
        array['breakfast','snack']::text[], array['sanduiche','rapido'],
        '["Fatie o ovo e monte no pão integral.","Leve ou coma na hora."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 2, 0), (v_recipe_id, v_b, 1, 1);
    end if;
  end if;

  -- 4 Pão com queijo e maçã
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Pão com queijo e maçã') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'pao frances' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'queijo minas frescal' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'maca' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Pão com queijo e maçã', 'Doce-salado equilibrado no café.', 1, 3, 'easy',
        array['breakfast','snack']::text[], array['rapido'],
        '["Monte o pão com queijo.","Acompanhe com maçã fatiada."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 1, 1), (v_recipe_id, v_c, 1, 2);
    end if;
  end if;

  -- 5 Cuscuz de milho com ovo
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Cuscuz de milho com ovo') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'cuscuz de milho cozido' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'ovo cozido' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Cuscuz de milho com ovo', 'Café nordestino rápido.', 1, 10, 'easy',
        array['breakfast']::text[], array['cuscuz','brasileiro'],
        '["Aqueça o cuscuz.","Sirva com ovos cozidos ou mexidos."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 2, 1);
    end if;
  end if;

  -- 6 Iogurte aveia e laranja
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Iogurte aveia e laranja') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'iogurte natural' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'aveia em flocos' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'laranja' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Iogurte aveia e laranja', 'Café cremoso com vitamina C.', 1, 5, 'easy',
        array['breakfast','snack']::text[], array['iogurte','fibras'],
        '["Misture iogurte e aveia.","Finalize com gomos de laranja."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 0.5, 1), (v_recipe_id, v_c, 1, 2);
    end if;
  end if;

  -- 7 Iogurte granola e morango
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Iogurte granola e morango') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'iogurte natural' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'granola' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'morango' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Iogurte granola e morango', 'Lanche crocante com fruta.', 1, 3, 'easy',
        array['breakfast','snack']::text[], array['granola','rapido'],
        '["Monte iogurte, granola e morangos fatiados."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 1, 1), (v_recipe_id, v_c, 1, 2);
    end if;
  end if;

  -- 8 Sanduíche rápido de atum
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Sanduíche rápido de atum') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'pao integral' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'atum em agua lata escorrida' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'tomate' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Sanduíche rápido de atum', 'Proteína prática no lanche.', 1, 5, 'easy',
        array['snack','lunch']::text[], array['sanduiche','atum'],
        '["Escorra o atum e misture com tomate picado.","Recheie o pão integral."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 2, 0), (v_recipe_id, v_b, 1, 1), (v_recipe_id, v_c, 0.5, 2);
    end if;
  end if;

  -- 9 Smoothie de banana e aveia
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Smoothie de banana e aveia') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'banana prata' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'aveia em flocos' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'leite integral' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Smoothie de banana e aveia', 'Bebida saciante em minutos.', 1, 5, 'easy',
        array['breakfast','snack']::text[], array['smoothie','rapido'],
        '["Bata banana, aveia e leite até homogeneizar."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 0.5, 1), (v_recipe_id, v_c, 1, 2);
    end if;
  end if;

  -- 10 Ovo cozido com banana
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Ovo cozido com banana') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'ovo cozido' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'banana prata' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Ovo cozido com banana', 'Lanche proteico sem preparo.', 1, 2, 'easy',
        array['snack']::text[], array['sem_cozimento'],
        '["Sirva ovo cozido com banana."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 1, 1);
    end if;
  end if;

  -- 11 Pão integral com cottage
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Pão integral com cottage') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'pao integral' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'queijo cottage' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Pão integral com cottage', 'Lanche proteico e leve.', 1, 3, 'easy',
        array['snack']::text[], array['cottage','rapido'],
        '["Espalhe cottage no pão integral."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 2, 0), (v_recipe_id, v_b, 1, 1);
    end if;
  end if;

  -- 12 Banana com pasta de amendoim
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Banana com pasta de amendoim') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'banana prata' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'pasta de amendoim' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Banana com pasta de amendoim', 'Energia rápida pré ou pós treino.', 1, 2, 'easy',
        array['snack']::text[], array['rapido'],
        '["Passe pasta de amendoim na banana."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 1, 1);
    end if;
  end if;

  -- 13 Macarrão com atum
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Macarrão com atum') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'macarrao cozido' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'atum em agua lata escorrida' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'tomate' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Macarrão com atum', 'Almoço rápido com massa e proteína.', 1, 12, 'easy',
        array['lunch','dinner']::text[], array['massa','atum'],
        '["Aqueça o macarrão.","Misture atum escorrido e tomate."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1.5, 0), (v_recipe_id, v_b, 1, 1), (v_recipe_id, v_c, 1, 2);
    end if;
  end if;

  -- 14 Bowl arroz frango e legumes
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Bowl arroz frango e legumes') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'arroz branco cozido' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'frango grelhado' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'brocolis cozido' and archived_at is null limit 1;
    select id into v_d from public.foods where source = 'global' and name_fold = 'cenoura crua' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null and v_d is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Bowl arroz frango e legumes', 'Marmita equilibrada em bowl.', 1, 15, 'easy',
        array['lunch','dinner']::text[], array['bowl','proteina'],
        '["Monte arroz, frango e legumes no bowl."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 2, 0), (v_recipe_id, v_b, 1, 1), (v_recipe_id, v_c, 1, 2), (v_recipe_id, v_d, 1, 3);
    end if;
  end if;

  -- 15 Omelete reforçado com legumes
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Omelete reforçado com legumes') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'ovo cozido' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'tomate' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'espinafre refogado' and archived_at is null limit 1;
    select id into v_d from public.foods where source = 'global' and name_fold = 'azeite de oliva' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null and v_d is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Omelete reforçado com legumes', 'Jantar proteico com verduras.', 1, 12, 'easy',
        array['lunch','dinner']::text[], array['ovo','legumes'],
        '["Refogue tomate e espinafre no azeite.","Adicione ovos batidos e cozinhe até firmar."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 3, 0), (v_recipe_id, v_b, 1, 1), (v_recipe_id, v_c, 1, 2), (v_recipe_id, v_d, 1, 3);
    end if;
  end if;

  -- 16 Arroz carne moída e brócolis
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Arroz carne moída e brócolis') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'arroz parboilizado cozido' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'carne moida magra cozida' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'brocolis cozido' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Arroz carne moída e brócolis', 'Prato completo para almoço.', 1, 15, 'easy',
        array['lunch','dinner']::text[], array['carne','legumes'],
        '["Monte arroz, carne moída e brócolis."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1.2, 0), (v_recipe_id, v_b, 1, 1), (v_recipe_id, v_c, 1, 2);
    end if;
  end if;

  -- 17 Frango com batata cozida
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Frango com batata cozida') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'frango grelhado' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'batata cozida' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Frango com batata cozida', 'Clássico simples de jantar.', 1, 15, 'easy',
        array['lunch','dinner']::text[], array['frango'],
        '["Sirva frango grelhado com batata cozida."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 1.5, 1);
    end if;
  end if;

  -- 18 Carne magra com batata-doce
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Carne magra com batata-doce') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'carne bovina magra grelhada' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'batata-doce cozida' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Carne magra com batata-doce', 'Prato fitness do dia a dia.', 1, 15, 'easy',
        array['lunch','dinner']::text[], array['proteina'],
        '["Monte carne grelhada com batata-doce."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 1.5, 1);
    end if;
  end if;

  -- 19 Tigela de sopa de legumes
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Tigela de sopa de legumes') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'sopa de legumes' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'pao integral' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Tigela de sopa de legumes', 'Jantar leve e reconfortante.', 1, 10, 'easy',
        array['lunch','dinner']::text[], array['sopa','leve'],
        '["Aqueça a sopa e acompanhe com pão integral."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 1, 1);
    end if;
  end if;

  -- 20 Wrap completo de frango
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Wrap completo de frango') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'wrap de frango e salada' and archived_at is null limit 1;
    if v_a is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Wrap completo de frango', 'Refeição portátil pronta.', 1, 5, 'easy',
        array['lunch','dinner','snack']::text[], array['wrap','rapido'],
        '["Use o wrap montado ou aqueça levemente antes de servir."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0);
    end if;
  end if;

  -- 21 Aveia com leite (ceia)
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Aveia com leite (ceia)') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'aveia em flocos' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'leite integral' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Aveia com leite (ceia)', 'Ceia leve antes de dormir.', 1, 5, 'easy',
        array['supper']::text[], array['ceia','leve'],
        '["Misture aveia e leite morno ou frio."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 0.5, 0), (v_recipe_id, v_b, 1, 1);
    end if;
  end if;

  -- 22 Iogurte com morango (ceia)
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Iogurte com morango (ceia)') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'iogurte natural' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'morango' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Iogurte com morango (ceia)', 'Doce leve para fechar o dia.', 1, 3, 'easy',
        array['supper','snack']::text[], array['ceia'],
        '["Misture iogurte com morangos."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 0.5, 1);
    end if;
  end if;

  -- 23 Sanduíche leve de peru
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Sanduíche leve de peru') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'pao integral' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'peito de peru' and archived_at is null limit 1;
    if v_a is not null and v_b is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Sanduíche leve de peru', 'Ceia ou lanche magro.', 1, 4, 'easy',
        array['supper','snack']::text[], array['sanduiche','leve'],
        '["Monte pão integral com peito de peru."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 2, 0), (v_recipe_id, v_b, 2, 1);
    end if;
  end if;

  -- 24 Vitamina leve de banana
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Vitamina leve de banana') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'vitamina de banana com leite' and archived_at is null limit 1;
    if v_a is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Vitamina leve de banana', 'Ceia líquida e leve.', 1, 3, 'easy',
        array['supper','breakfast']::text[], array['vitamina','leve'],
        '["Bata ou sirva a vitamina de banana com leite."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 0.75, 0);
    end if;
  end if;

  -- 25 Tapioca ovo e queijo minas
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Tapioca ovo e queijo minas') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'tapioca goma hidratada' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'ovo cozido' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'queijo minas frescal' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Tapioca ovo e queijo minas', 'Café nordestino completo.', 1, 10, 'easy',
        array['breakfast']::text[], array['tapioca','proteina'],
        '["Prepare a tapioca.","Recheie com ovo e queijo minas."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 1, 0), (v_recipe_id, v_b, 1, 1), (v_recipe_id, v_c, 1, 2);
    end if;
  end if;

  -- 26 Mix de frutas da estação
  if not exists (
    select 1 from public.nutrition_recipes where source = 'global' and lower(name) = lower('Mix de frutas da estação') and archived_at is null
  ) then
    select id into v_a from public.foods where source = 'global' and name_fold = 'banana prata' and archived_at is null limit 1;
    select id into v_b from public.foods where source = 'global' and name_fold = 'mamao papaia' and archived_at is null limit 1;
    select id into v_c from public.foods where source = 'global' and name_fold = 'laranja' and archived_at is null limit 1;
    if v_a is not null and v_b is not null and v_c is not null then
      insert into public.nutrition_recipes (source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
      values ('global', 'Mix de frutas da estação', 'Lanche natural sem fogão.', 1, 5, 'easy',
        array['snack','breakfast']::text[], array['frutas'],
        '["Corte as frutas e sirva juntas."]'::jsonb, false)
      returning id into v_recipe_id;
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position) values
        (v_recipe_id, v_a, 0.5, 0), (v_recipe_id, v_b, 0.5, 1), (v_recipe_id, v_c, 0.5, 2);
    end if;
  end if;
end;
$$;
