-- Focused hardening for Nutrition and the hot economy write paths.
-- All RPCs are called only by the Express backend through service_role.

alter table public.daily_workout_rewards
  add column if not exists applied_at timestamptz;

alter table public.workout_history
  add column if not exists reward_finalized_at timestamptz;

-- Existing rows are considered applied when either history or the daily profile
-- marker proves that the old multi-step flow reached the economic write.
update public.daily_workout_rewards d
set applied_at = coalesce(d.applied_at, d.created_at)
from public.profiles p
where p.id = d.user_id
  and d.applied_at is null
  and (
    exists (
      select 1 from public.workout_history h
      where h.id = d.workout_history_id and coalesce(h.xp_ganho, 0) > 0
    )
    or (
      p.xp_diario->>'data_reset' = d.day_key::text
      and coalesce((p.xp_diario->>'workout_awarded_today')::boolean, false)
      and coalesce((p.xp_diario->>'workout_reward_xp')::integer, 0) = d.xp_awarded
    )
  );

update public.workout_history h
set reward_finalized_at = coalesce(h.reward_finalized_at, d.applied_at, h.created_at)
from public.daily_workout_rewards d
where d.workout_history_id = h.id
  and d.applied_at is not null
  and h.reward_finalized_at is null;

create or replace function public.evolyn_apply_economy_delta(
  p_user_id uuid,
  p_day_key date,
  p_xp integer default 0,
  p_activity_xp integer default 0,
  p_workout_xp integer default 0,
  p_leaves integer default 0,
  p_golden integer default 0,
  p_frozen integer default 0,
  p_cosmetic_id text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gam jsonb;
  v_xp_day jsonb;
  v_cos jsonb;
  v_inv jsonb;
  v_pref jsonb;
  v_gems integer;
  v_old_xp bigint;
  v_new_xp bigint;
  v_old_blocks integer;
  v_new_blocks integer;
  v_derived_leaves integer;
  v_total_leaves integer;
  v_week_key text;
  v_week jsonb;
  v_items jsonb;
  v_frozen_current integer;
  v_frozen_added integer;
begin
  if least(p_xp, p_activity_xp, p_workout_xp, p_leaves, p_golden, p_frozen) < 0 then
    raise exception using errcode = 'P0001', message = 'invalid_economy_delta';
  end if;

  select coalesce(gamificacao, '{}'::jsonb), coalesce(xp_diario, '{}'::jsonb),
    coalesce(cosmeticos, '{}'::jsonb), coalesce(inventario, '{"itens":[]}'::jsonb),
    coalesce(preferencias, '{}'::jsonb), greatest(0, coalesce(gems, 0))
  into v_gam, v_xp_day, v_cos, v_inv, v_pref, v_gems
  from public.profiles where id = p_user_id for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  if coalesce(v_xp_day->>'data_reset', '') <> p_day_key::text then
    v_xp_day := jsonb_build_object(
      'ganho_hoje', 0, 'data_reset', p_day_key::text,
      'activity_ganho_hoje', 0, 'workout_awarded_today', false,
      'note_rewarded_ids', '[]'::jsonb
    );
  end if;

  v_old_xp := greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0));
  v_new_xp := v_old_xp + p_xp;
  v_gam := jsonb_set(v_gam, '{nivel_xp}', to_jsonb(v_new_xp), true);
  v_xp_day := jsonb_set(
    v_xp_day, '{ganho_hoje}',
    to_jsonb(greatest(0, coalesce((v_xp_day->>'ganho_hoje')::integer, 0)) + p_xp), true
  );
  if p_activity_xp > 0 then
    v_xp_day := jsonb_set(
      v_xp_day, '{activity_ganho_hoje}',
      to_jsonb(greatest(0, coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0)) + p_activity_xp), true
    );
  end if;
  if p_workout_xp > 0 then
    v_xp_day := jsonb_set(v_xp_day, '{workout_awarded_today}', 'true'::jsonb, true);
    v_xp_day := jsonb_set(v_xp_day, '{workout_reward_xp}', to_jsonb(p_workout_xp), true);
  end if;

  v_old_blocks := greatest(0, coalesce((v_cos->>'moedas_xp_blocos')::integer, floor(v_old_xp / 10.0)::integer));
  v_new_blocks := floor(v_new_xp / 10.0)::integer;
  v_derived_leaves := greatest(0, v_new_blocks - v_old_blocks);
  v_total_leaves := p_leaves + v_derived_leaves;
  if v_total_leaves > 0 then
    v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + v_total_leaves), true);
    v_cos := jsonb_set(v_cos, '{moedas_total_ganhas}', to_jsonb(greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::integer, coalesce((v_cos->>'moedas')::integer, 0))) + v_total_leaves), true);
  end if;
  v_cos := jsonb_set(v_cos, '{moedas_xp_blocos}', to_jsonb(greatest(v_old_blocks, v_new_blocks)), true);

  v_week_key := (p_day_key - extract(dow from p_day_key)::integer)::text;
  v_week := v_gam->'week_stats';
  if v_week is null or coalesce(v_week->>'week_key', '') <> v_week_key then
    if v_week is not null then
      v_gam := jsonb_set(v_gam, '{week_stats_prev}', v_week, true);
    end if;
    v_week := jsonb_build_object('week_key', v_week_key, 'xp', 0, 'moedas', 0);
  end if;
  v_week := jsonb_set(v_week, '{xp}', to_jsonb(greatest(0, coalesce((v_week->>'xp')::integer, 0)) + p_xp), true);
  v_week := jsonb_set(v_week, '{moedas}', to_jsonb(greatest(0, coalesce((v_week->>'moedas')::integer, 0)) + v_total_leaves), true);
  v_gam := jsonb_set(v_gam, '{week_stats}', v_week, true);

  if p_golden > 0 then v_gems := v_gems + p_golden; end if;

  select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
  into v_frozen_current
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' in ('frozen_streak', 'energy_drink');
  v_frozen_added := least(p_frozen, greatest(0, 99 - v_frozen_current));
  if p_frozen > 0 then
    select coalesce(jsonb_agg(item), '[]'::jsonb) into v_items
    from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
    where item->>'item_id' not in ('frozen_streak', 'energy_drink');
    if v_frozen_current + v_frozen_added > 0 then
      v_items := v_items || jsonb_build_array(jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_frozen_current + v_frozen_added));
    end if;
    v_inv := jsonb_set(v_inv, '{itens}', v_items, true);
  end if;

  if nullif(trim(p_cosmetic_id), '') is not null and not exists (
    select 1 from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id)
    where owned.id = p_cosmetic_id
  ) then
    v_cos := jsonb_set(v_cos, '{desbloqueados}', coalesce(v_cos->'desbloqueados', '[]'::jsonb) || jsonb_build_array(p_cosmetic_id), true);
    v_cos := jsonb_set(v_cos, '{desbloqueios_pendentes}', coalesce(v_cos->'desbloqueios_pendentes', '[]'::jsonb) || jsonb_build_array(p_cosmetic_id), true);
    v_pref := jsonb_set(v_pref, '{unseen_cosmetic_ids}', coalesce(v_pref->'unseen_cosmetic_ids', '[]'::jsonb) || jsonb_build_array(p_cosmetic_id), true);
  end if;

  update public.profiles set gamificacao = v_gam, xp_diario = v_xp_day,
    cosmeticos = v_cos, inventario = v_inv, preferencias = v_pref,
    gems = v_gems, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object(
    'xp', p_xp, 'leaves', v_total_leaves, 'golden', p_golden,
    'frozen', v_frozen_added, 'profile', jsonb_build_object(
      'gamificacao', v_gam, 'xp_diario', v_xp_day, 'cosmeticos', v_cos,
      'inventario', v_inv, 'preferencias', v_pref, 'gems', v_gems
    )
  );
end;
$$;

create or replace function public.write_user_nutrition_recipe(
  p_user_id uuid,
  p_recipe_id uuid,
  p_patch jsonb,
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_recipe public.nutrition_recipes%rowtype;
  v_item jsonb;
  v_position integer := 0;
  v_food_id uuid;
begin
  if p_recipe_id is null then
    insert into public.nutrition_recipes (
      owner_user_id, source, name, description, servings, prep_minutes,
      difficulty, meal_types, tags, instructions, verified
    ) values (
      p_user_id, 'user', trim(p_patch->>'name'), p_patch->>'description',
      greatest(0.01, coalesce((p_patch->>'servings')::numeric, 1)),
      (p_patch->>'prep_minutes')::integer, coalesce(nullif(p_patch->>'difficulty', ''), 'easy'),
      coalesce(array(select jsonb_array_elements_text(p_patch->'meal_types')), '{}'::text[]),
      coalesce(array(select jsonb_array_elements_text(p_patch->'tags')), '{}'::text[]),
      coalesce(p_patch->'instructions', '[]'::jsonb), false
    ) returning * into v_recipe;
  else
    select * into v_recipe from public.nutrition_recipes
    where id = p_recipe_id and owner_user_id = p_user_id and source = 'user'
    for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'recipe_not_found';
    end if;
    update public.nutrition_recipes set
      name = case when p_patch ? 'name' then trim(p_patch->>'name') else name end,
      description = case when p_patch ? 'description' then p_patch->>'description' else description end,
      servings = case when p_patch ? 'servings' then greatest(0.01, (p_patch->>'servings')::numeric) else servings end,
      prep_minutes = case when p_patch ? 'prep_minutes' then (p_patch->>'prep_minutes')::integer else prep_minutes end,
      difficulty = case when p_patch ? 'difficulty' then p_patch->>'difficulty' else difficulty end,
      meal_types = case when p_patch ? 'meal_types' then array(select jsonb_array_elements_text(p_patch->'meal_types')) else meal_types end,
      tags = case when p_patch ? 'tags' then array(select jsonb_array_elements_text(p_patch->'tags')) else tags end,
      instructions = case when p_patch ? 'instructions' then p_patch->'instructions' else instructions end
    where id = p_recipe_id returning * into v_recipe;
  end if;

  if p_items is not null then
    if jsonb_typeof(p_items) <> 'array' then
      raise exception using errcode = 'P0001', message = 'invalid_recipe_items';
    end if;
    for v_item in select value from jsonb_array_elements(p_items)
    loop
      v_food_id := (v_item->>'food_id')::uuid;
      if not exists (
        select 1 from public.foods f
        where f.id = v_food_id and f.archived_at is null
          and (f.source = 'global' or (f.source = 'user' and f.owner_user_id = p_user_id))
      ) then
        raise exception using errcode = 'P0002', message = 'food_not_found';
      end if;
    end loop;
    delete from public.nutrition_recipe_items where recipe_id = v_recipe.id;
    v_position := 0;
    for v_item in select value from jsonb_array_elements(p_items)
    loop
      insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, grams, position, note)
      values (
        v_recipe.id, (v_item->>'food_id')::uuid,
        greatest(0.001, coalesce((v_item->>'quantity')::numeric, 1)),
        case when nullif(v_item->>'grams', '') is null then null else greatest(0.01, (v_item->>'grams')::numeric) end,
        v_position, nullif(v_item->>'note', '')
      );
      v_position := v_position + 1;
    end loop;
  end if;

  return to_jsonb(v_recipe);
end;
$$;

create or replace function public.merge_gamification_derived_state(
  p_user_id uuid,
  p_gamification_patch jsonb,
  p_xp_diario jsonb,
  p_frozen_delta integer default 0
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gam jsonb;
  v_xp_day jsonb;
  v_inv jsonb;
  v_items jsonb;
  v_frozen_current integer;
  v_frozen_next integer;
begin
  select coalesce(gamificacao, '{}'::jsonb), coalesce(xp_diario, '{}'::jsonb),
    coalesce(inventario, '{"itens":[]}'::jsonb)
  into v_gam, v_xp_day, v_inv
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;

  -- Only derived keys are supplied by the server. Economy-owned keys already
  -- present in gamificacao remain untouched by this merge.
  v_gam := v_gam || coalesce(p_gamification_patch, '{}'::jsonb);

  if coalesce(p_xp_diario->>'data_reset', '') > coalesce(v_xp_day->>'data_reset', '') then
    v_xp_day := p_xp_diario;
  elsif coalesce(p_xp_diario->>'data_reset', '') = coalesce(v_xp_day->>'data_reset', '') then
    -- The locked database values win for counters; the desired object only
    -- supplies defaults missing from legacy rows.
    v_xp_day := coalesce(p_xp_diario, '{}'::jsonb) || v_xp_day;
  end if;

  if p_frozen_delta <> 0 then
    select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
    into v_frozen_current
    from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
    where item->>'item_id' in ('frozen_streak', 'energy_drink');
    v_frozen_next := greatest(0, least(99, v_frozen_current + p_frozen_delta));
    select coalesce(jsonb_agg(item), '[]'::jsonb) into v_items
    from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
    where item->>'item_id' not in ('frozen_streak', 'energy_drink');
    if v_frozen_next > 0 then
      v_items := v_items || jsonb_build_array(
        jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_frozen_next)
      );
    end if;
    v_inv := jsonb_set(v_inv, '{itens}', v_items, true);
  end if;

  update public.profiles set gamificacao = v_gam, xp_diario = v_xp_day,
    inventario = v_inv, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object('gamificacao', v_gam, 'xp_diario', v_xp_day, 'inventario', v_inv);
end;
$$;

create or replace function public.claim_daily_gift_atomic(
  p_user_id uuid,
  p_day_key date,
  p_reward jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_claim public.daily_reward_claims%rowtype;
  v_xp_day jsonb;
  v_type text;
  v_amount integer;
  v_grant jsonb;
begin
  select coalesce(xp_diario, '{}'::jsonb) into v_xp_day
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  if coalesce(v_xp_day->>'data_reset', '') <> p_day_key::text
    or coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0) < 250 then
    raise exception using errcode = 'P0001', message = 'daily_gift_locked';
  end if;

  insert into public.daily_reward_claims (user_id, day_key, unlocked_at)
  values (p_user_id, p_day_key, now()) on conflict (user_id, day_key) do nothing;
  select * into v_claim from public.daily_reward_claims
  where user_id = p_user_id and day_key = p_day_key for update;
  if v_claim.claimed_at is not null and v_claim.reward_payload is not null then
    return jsonb_build_object('status', 'already_claimed', 'reward', v_claim.reward_payload, 'claimed_at', v_claim.claimed_at);
  end if;

  v_type := p_reward->>'type';
  if v_type = 'xp' then
    v_amount := coalesce((p_reward->>'xp')::integer, 0);
    if v_amount not in (25, 35, 50) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_amount, 0, 0, 0, 0, 0, null);
  elsif v_type = 'leaves' then
    v_amount := coalesce((p_reward->>'leaves')::integer, 0);
    if not (v_amount between 10 and 30 or (coalesce((p_reward->>'fallback')::boolean, false) and v_amount = 1000)) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_amount, 0, 0, null);
  elsif v_type = 'golden' then
    v_amount := coalesce((p_reward->>'golden')::integer, 0);
    if not (v_amount between 1 and 3 or (coalesce((p_reward->>'fallback')::boolean, false) and v_amount = 100)) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, v_amount, 0, null);
  elsif v_type = 'frozen' then
    if coalesce((p_reward->>'frozen')::integer, 0) <> 1 then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 1, null);
  elsif v_type in ('legendary_border', 'mythic_title', 'secret') then
    if nullif(trim(p_reward->>'cosmetic_id'), '') is null then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 0, p_reward->>'cosmetic_id');
  else
    raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward';
  end if;

  update public.daily_reward_claims set claimed_at = now(), reward_type = v_type, reward_payload = p_reward
  where user_id = p_user_id and day_key = p_day_key returning * into v_claim;
  return jsonb_build_object('status', 'awarded', 'reward', p_reward, 'claimed_at', v_claim.claimed_at, 'grant', v_grant);
end;
$$;

create or replace function public.finalize_daily_workout_reward(
  p_user_id uuid,
  p_history_id uuid,
  p_day_key date,
  p_candidate_xp integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_history public.workout_history%rowtype;
  v_reward public.daily_workout_rewards%rowtype;
  v_inserted integer;
  v_xp integer := 0;
  v_grant jsonb;
begin
  if p_candidate_xp < 100 or p_candidate_xp > 150 then
    raise exception using errcode = 'P0001', message = 'invalid_workout_xp';
  end if;
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  select * into v_history from public.workout_history
  where id = p_history_id and usuario_id = p_user_id and atividade is null for update;
  if not found then raise exception using errcode = 'P0002', message = 'workout_history_not_found'; end if;
  if v_history.reward_finalized_at is not null then
    return jsonb_build_object('status', 'already_finalized', 'xp', v_history.xp_ganho, 'first_workout_today', v_history.xp_ganho > 0);
  end if;

  insert into public.daily_workout_rewards (user_id, day_key, xp_awarded, workout_history_id)
  values (p_user_id, p_day_key, p_candidate_xp, p_history_id)
  on conflict (user_id, day_key) do nothing;
  get diagnostics v_inserted = row_count;
  select * into v_reward from public.daily_workout_rewards
  where user_id = p_user_id and day_key = p_day_key for update;

  if v_reward.applied_at is null then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_reward.xp_awarded, 0, v_reward.xp_awarded, 0, 0, 0, null);
    update public.daily_workout_rewards set applied_at = now() where user_id = p_user_id and day_key = p_day_key;
    update public.workout_history set xp_ganho = v_reward.xp_awarded, reward_finalized_at = now()
    where id = v_reward.workout_history_id and usuario_id = p_user_id;
  end if;

  if v_reward.workout_history_id = p_history_id then v_xp := v_reward.xp_awarded; end if;
  update public.workout_history set xp_ganho = v_xp, reward_finalized_at = now()
  where id = p_history_id and usuario_id = p_user_id;
  return jsonb_build_object('status', case when v_inserted > 0 then 'awarded' else 'finalized' end,
    'xp', v_xp, 'first_workout_today', v_xp > 0, 'grant', v_grant);
end;
$$;

create or replace function public.complete_activity_atomic(
  p_user_id uuid,
  p_activity_id uuid,
  p_client_completion_id uuid,
  p_kind text,
  p_day_key date,
  p_completed_at timestamptz,
  p_occurrence_key text,
  p_routine_id uuid,
  p_metrics jsonb,
  p_note text,
  p_duration_min integer,
  p_value numeric,
  p_source text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_activity public.activities%rowtype;
  v_existing public.activity_logs%rowtype;
  v_log public.activity_logs%rowtype;
  v_xp_day jsonb;
  v_used integer;
  v_base integer;
  v_bonus integer := 0;
  v_awarded integer;
  v_metrics jsonb := coalesce(p_metrics, '{}'::jsonb);
  v_grant jsonb;
begin
  if p_kind not in ('full', 'minimum') or p_source not in ('quick', 'routine') then
    raise exception using errcode = 'P0001', message = 'invalid_activity_completion';
  end if;
  select * into v_activity from public.activities
  where id = p_activity_id and user_id = p_user_id and archived_at is null;
  if not found then raise exception using errcode = 'P0002', message = 'activity_not_found'; end if;
  select coalesce(xp_diario, '{}'::jsonb) into v_xp_day from public.profiles
  where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  select * into v_existing from public.activity_logs
  where user_id = p_user_id and client_completion_id = p_client_completion_id;
  if found then return jsonb_build_object('status', 'duplicate', 'log', to_jsonb(v_existing)); end if;

  v_base := case when exists (
    select 1 from public.activity_logs where user_id = p_user_id and activity_id = p_activity_id and day_key = p_day_key
  ) then 0 when p_kind = 'minimum' then 10 else 25 end;

  if p_routine_id is not null then
    if not exists (
      select 1 from public.routines r join public.routine_items ri on ri.routine_id = r.id
      where r.id = p_routine_id and r.user_id = p_user_id and r.archived_at is null and ri.activity_id = p_activity_id
    ) then raise exception using errcode = 'P0002', message = 'routine_not_found'; end if;
    if exists (
      select 1 from public.routine_items ri
      left join public.activities a
        on a.id = ri.activity_id and a.user_id = p_user_id and a.archived_at is null
      where ri.routine_id = p_routine_id and a.id is null
    ) then raise exception using errcode = 'P0002', message = 'routine_not_runnable'; end if;
    if not exists (
      select 1 from public.routine_items ri
      join public.activities a on a.id = ri.activity_id and a.user_id = p_user_id and a.archived_at is null
      where ri.routine_id = p_routine_id
        and ri.activity_id <> p_activity_id
        and not exists (
          select 1 from public.activity_logs l where l.user_id = p_user_id and l.routine_id = p_routine_id
            and l.activity_id = ri.activity_id and l.day_key = p_day_key
        )
    ) and not exists (
      select 1 from public.activity_logs l where l.user_id = p_user_id and l.routine_id = p_routine_id
        and l.day_key = p_day_key and coalesce((l.metrics->>'routine_bonus_xp')::integer, 0) > 0
    ) then
      v_bonus := 10;
      v_metrics := jsonb_set(v_metrics, '{routine_bonus_xp}', to_jsonb(v_bonus), true);
    end if;
  end if;

  if coalesce(v_xp_day->>'data_reset', '') <> p_day_key::text then v_used := 0;
  else v_used := greatest(0, coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0)); end if;
  v_awarded := least(v_base + v_bonus, greatest(0, 250 - v_used));

  insert into public.activity_logs (
    user_id, activity_id, activity_name_snapshot, routine_id, day_key, completed_at,
    kind, occurrence_key, client_completion_id, metrics, note, duration_min, value,
    xp_awarded, leaves_awarded, source
  ) values (
    p_user_id, p_activity_id, v_activity.name, p_routine_id, p_day_key, p_completed_at,
    p_kind, p_occurrence_key, p_client_completion_id, v_metrics, p_note, p_duration_min,
    p_value, v_awarded, 0, p_source
  ) returning * into v_log;

  v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_awarded, v_awarded, 0, 0, 0, 0, null);
  return jsonb_build_object('status', 'awarded', 'log', to_jsonb(v_log), 'xp', v_awarded,
    'routine_bonus_xp', v_bonus, 'first_of_day', v_base > 0, 'grant', v_grant);
end;
$$;

revoke all on function public.evolyn_apply_economy_delta(uuid, date, integer, integer, integer, integer, integer, integer, text) from public, anon, authenticated;
revoke all on function public.write_user_nutrition_recipe(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.merge_gamification_derived_state(uuid, jsonb, jsonb, integer) from public, anon, authenticated;
revoke all on function public.claim_daily_gift_atomic(uuid, date, jsonb) from public, anon, authenticated;
revoke all on function public.finalize_daily_workout_reward(uuid, uuid, date, integer) from public, anon, authenticated;
revoke all on function public.complete_activity_atomic(uuid, uuid, uuid, text, date, timestamptz, text, uuid, jsonb, text, integer, numeric, text) from public, anon, authenticated;

grant execute on function public.evolyn_apply_economy_delta(uuid, date, integer, integer, integer, integer, integer, integer, text) to service_role;
grant execute on function public.write_user_nutrition_recipe(uuid, uuid, jsonb, jsonb) to service_role;
grant execute on function public.merge_gamification_derived_state(uuid, jsonb, jsonb, integer) to service_role;
grant execute on function public.claim_daily_gift_atomic(uuid, date, jsonb) to service_role;
grant execute on function public.finalize_daily_workout_reward(uuid, uuid, date, integer) to service_role;
grant execute on function public.complete_activity_atomic(uuid, uuid, uuid, text, date, timestamptz, text, uuid, jsonb, text, integer, numeric, text) to service_role;
