-- Consolidation: distributed auth throttling, Google Calendar, nutrition provenance,
-- integrity indexes and removal of the isolated AFK relic.

create table public.auth_rate_limits (
  bucket text not null,
  key_hash text not null,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  blocked_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (bucket, key_hash)
);

alter table public.auth_rate_limits enable row level security;
revoke all on table public.auth_rate_limits from anon, authenticated;
grant all on table public.auth_rate_limits to service_role;

create or replace function public.consume_auth_rate_limit(
  p_bucket text,
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer,
  p_block_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_row public.auth_rate_limits%rowtype;
  now_at timestamptz := clock_timestamp();
  next_attempts integer;
  next_blocked_until timestamptz;
begin
  if p_bucket = '' or p_key_hash = '' or p_limit < 1 or p_window_seconds < 1 or p_block_seconds < 1 then
    raise exception 'invalid_rate_limit_arguments';
  end if;

  insert into public.auth_rate_limits (bucket, key_hash)
  values (p_bucket, p_key_hash)
  on conflict (bucket, key_hash) do nothing;

  select * into current_row
  from public.auth_rate_limits
  where bucket = p_bucket and key_hash = p_key_hash
  for update;

  if current_row.blocked_until is not null and current_row.blocked_until > now_at then
    return jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', greatest(1, ceil(extract(epoch from current_row.blocked_until - now_at))::integer)
    );
  end if;

  if current_row.window_started_at + make_interval(secs => p_window_seconds) <= now_at then
    next_attempts := 1;
    next_blocked_until := null;
    update public.auth_rate_limits
    set window_started_at = now_at, attempts = next_attempts, blocked_until = null, updated_at = now_at
    where bucket = p_bucket and key_hash = p_key_hash;
  else
    next_attempts := current_row.attempts + 1;
    next_blocked_until := case
      when next_attempts > p_limit then now_at + make_interval(secs => p_block_seconds)
      else null
    end;
    update public.auth_rate_limits
    set attempts = next_attempts, blocked_until = next_blocked_until, updated_at = now_at
    where bucket = p_bucket and key_hash = p_key_hash;
  end if;

  return jsonb_build_object(
    'allowed', next_attempts <= p_limit,
    'retry_after_seconds', case when next_blocked_until is null then 0 else p_block_seconds end
  );
end;
$$;

revoke all on function public.consume_auth_rate_limit(text, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_auth_rate_limit(text, text, integer, integer, integer) to service_role;

create index auth_rate_limits_updated_at_idx on public.auth_rate_limits (updated_at);

create table public.google_calendar_oauth_states (
  state_hash text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.google_calendar_connections (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  google_account_email text not null,
  encrypted_refresh_token text not null,
  selected_calendar_id text,
  selected_calendar_name text,
  next_sync_token text,
  sync_enabled boolean not null default true,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.google_calendar_event_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source_type text not null check (source_type in ('activity', 'routine', 'workout', 'reminder')),
  source_id text not null,
  calendar_id text not null,
  google_event_id text not null,
  google_etag text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source_type, source_id, calendar_id),
  unique (user_id, calendar_id, google_event_id)
);

create table public.google_calendar_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  calendar_id text not null,
  google_event_id text not null,
  title text not null,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  all_day_date date,
  recurrence jsonb not null default '[]'::jsonb,
  status text not null default 'suggested' check (status in ('suggested', 'converting', 'cancelled', 'dismissed', 'converted')),
  converted_type text check (converted_type is null or converted_type in ('activity', 'routine')),
  converted_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, calendar_id, google_event_id)
);

alter table public.google_calendar_oauth_states enable row level security;
alter table public.google_calendar_connections enable row level security;
alter table public.google_calendar_event_links enable row level security;
alter table public.google_calendar_imports enable row level security;

revoke all on table public.google_calendar_oauth_states from anon, authenticated;
revoke all on table public.google_calendar_connections from anon, authenticated;
revoke all on table public.google_calendar_event_links from anon, authenticated;
revoke all on table public.google_calendar_imports from anon, authenticated;
grant all on table public.google_calendar_oauth_states to service_role;
grant all on table public.google_calendar_connections to service_role;
grant all on table public.google_calendar_event_links to service_role;
grant all on table public.google_calendar_imports to service_role;

create index google_calendar_oauth_states_expires_idx on public.google_calendar_oauth_states (expires_at);
create index google_calendar_event_links_user_idx on public.google_calendar_event_links (user_id, updated_at desc);
create index google_calendar_imports_user_status_idx on public.google_calendar_imports (user_id, status, starts_at);

create or replace function public.disconnect_google_calendar(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.google_calendar_oauth_states where user_id = p_user_id;
  delete from public.google_calendar_imports where user_id = p_user_id;
  delete from public.google_calendar_event_links where user_id = p_user_id;
  delete from public.google_calendar_connections where user_id = p_user_id;
end;
$$;

revoke all on function public.disconnect_google_calendar(uuid) from public, anon, authenticated;
grant execute on function public.disconnect_google_calendar(uuid) to service_role;

alter table public.foods
  add column if not exists external_source text,
  add column if not exists external_id text,
  add column if not exists source_license text,
  add column if not exists source_url text;

create unique index foods_external_source_id_idx
  on public.foods (external_source, external_id)
  where external_source is not null and external_id is not null;

create index if not exists app_suggestions_user_id_idx on public.app_suggestions (user_id);
create index if not exists food_favorites_food_id_idx on public.food_favorites (food_id);
create index if not exists food_logs_food_id_idx on public.food_logs (food_id);
create index if not exists nutrition_recipe_favorites_recipe_id_idx on public.nutrition_recipe_favorites (recipe_id);
create index if not exists user_reports_reporter_id_idx on public.user_reports (reporter_id);
create index if not exists user_reports_revisado_por_idx on public.user_reports (revisado_por);

alter table public.daily_reward_claims
  drop constraint daily_reward_claims_user_id_day_key_key,
  add constraint daily_reward_claims_pkey primary key (user_id, day_key);

alter table public.daily_workout_rewards
  drop constraint daily_workout_rewards_user_id_day_key_key,
  add constraint daily_workout_rewards_pkey primary key (user_id, day_key);

drop table if exists public.user_afk_state;

-- Remove duplicate catalog rows left by repeated nutrition seeds while preserving
-- every user log/favorite and recipe ingredient reference.
create temporary table food_dedupe_map on commit drop as
with ranked as (
  select
    id,
    first_value(id) over (
      partition by name_fold, serving_grams, calories, protein_g, carbs_g, fat_g
      order by created_at, id
    ) as keep_id,
    row_number() over (
      partition by name_fold, serving_grams, calories, protein_g, carbs_g, fat_g
      order by created_at, id
    ) as position
  from public.foods
  where source = 'global' and archived_at is null
)
select id as drop_id, keep_id from ranked where position > 1;

update public.food_logs log
set food_id = map.keep_id
from food_dedupe_map map
where log.food_id = map.drop_id;

delete from public.food_favorites favorite
using food_dedupe_map map
where favorite.food_id = map.drop_id
  and exists (
    select 1 from public.food_favorites kept
    where kept.user_id = favorite.user_id and kept.food_id = map.keep_id
  );

update public.food_favorites favorite
set food_id = map.keep_id
from food_dedupe_map map
where favorite.food_id = map.drop_id;

update public.nutrition_recipe_items item
set food_id = map.keep_id
from food_dedupe_map map
where item.food_id = map.drop_id;

delete from public.foods food
using food_dedupe_map map
where food.id = map.drop_id;

create temporary table recipe_dedupe_map on commit drop as
with ranked as (
  select
    id,
    first_value(id) over (partition by name order by created_at, id) as keep_id,
    row_number() over (partition by name order by created_at, id) as position
  from public.nutrition_recipes
  where source = 'global' and archived_at is null
)
select id as drop_id, keep_id from ranked where position > 1;

delete from public.nutrition_recipe_favorites favorite
using recipe_dedupe_map map
where favorite.recipe_id = map.drop_id
  and exists (
    select 1 from public.nutrition_recipe_favorites kept
    where kept.user_id = favorite.user_id and kept.recipe_id = map.keep_id
  );

update public.nutrition_recipe_favorites favorite
set recipe_id = map.keep_id
from recipe_dedupe_map map
where favorite.recipe_id = map.drop_id;

delete from public.nutrition_recipe_items item
using recipe_dedupe_map map
where item.recipe_id = map.drop_id;

delete from public.nutrition_recipes recipe
using recipe_dedupe_map map
where recipe.id = map.drop_id;

-- USDA FoodData Central values are per serving below and are CC0/public domain.
-- external_id is the authoritative FDC id so future imports remain idempotent.
insert into public.foods (
  owner_user_id, source, name, emoji, serving_description, serving_grams,
  calories, protein_g, carbs_g, fat_g, fiber_g, sodium_mg,
  name_fold, verified, external_source, external_id, source_license, source_url
)
values
  (null, 'global', 'Arroz parboilizado cozido', '🍚', '100 g', 100, 123, 2.91, 26, 0.37, 0.9, 2, 'arroz parboilizado cozido', true, 'usda_fdc', '169708', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/169708'),
  (null, 'global', 'Feijão preto cozido', '🫘', '1 concha (100 g)', 100, 132, 8.86, 23.7, 0.54, 8.7, 1, 'feijao preto cozido', true, 'usda_fdc', '173735', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/173735'),
  (null, 'global', 'Ovo inteiro cozido (100 g)', '🥚', '2 unidades (100 g)', 100, 155, 12.6, 1.12, 10.6, 0, 124, 'ovo inteiro cozido 100 g', true, 'usda_fdc', '173424', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/173424'),
  (null, 'global', 'Carne moída magra cozida', '🥩', '100 g', 100, 214, 26.6, 0, 11.1, 0, 61, 'carne moida magra cozida', true, 'usda_fdc', '171795', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/171795'),
  (null, 'global', 'Banana comum', '🍌', '1 porção (100 g)', 100, 89, 1.09, 22.8, 0.33, 2.6, 1, 'banana comum', true, 'usda_fdc', '173944', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/173944'),
  (null, 'global', 'Pão de forma integral', '🍞', '1 fatia (25 g)', 25, 63, 3.1, 10.68, 0.88, 1.5, 114, 'pao de forma integral', true, 'usda_fdc', '172688', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/172688'),
  (null, 'global', 'Leite integral', '🥛', '1 copo (200 ml)', 200, 120, 6.54, 9.26, 6.4, 0, 76, 'leite integral', true, 'usda_fdc', '746782', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/746782')
on conflict (external_source, external_id) where external_source is not null and external_id is not null
do update set
  name = excluded.name,
  emoji = excluded.emoji,
  serving_description = excluded.serving_description,
  serving_grams = excluded.serving_grams,
  calories = excluded.calories,
  protein_g = excluded.protein_g,
  carbs_g = excluded.carbs_g,
  fat_g = excluded.fat_g,
  fiber_g = excluded.fiber_g,
  sodium_mg = excluded.sodium_mg,
  source_license = excluded.source_license,
  source_url = excluded.source_url,
  verified = true,
  updated_at = now();

do $$
declare
  v_recipe_id uuid;
begin
  if not exists (select 1 from public.nutrition_recipes where name = 'Cuscuz com ovo e queijo minas' and source = 'global') then
    insert into public.nutrition_recipes (owner_user_id, source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
    values (null, 'global', 'Cuscuz com ovo e queijo minas', 'Café da manhã brasileiro com carboidrato e proteína.', 1, 12, 'easy', array['breakfast','snack'], array['brasileiro','proteina'], '["Aqueça o cuscuz já cozido.","Sirva com o ovo e o queijo minas."]'::jsonb, true)
    returning id into v_recipe_id;
    insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position)
    select v_recipe_id, id, 1, position from (
      select id, 0 position from public.foods where name = 'Cuscuz de milho cozido' and source = 'global' limit 1
    ) food;
    insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position)
    select v_recipe_id, id, 2, 1 from public.foods where name = 'Ovo cozido' and source = 'global' limit 1;
    insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position)
    select v_recipe_id, id, 1, 2 from public.foods where name = 'Queijo minas frescal' and source = 'global' limit 1;
  end if;

  if not exists (select 1 from public.nutrition_recipes where name = 'Arroz parboilizado, feijão preto e carne moída' and source = 'global') then
    insert into public.nutrition_recipes (owner_user_id, source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
    values (null, 'global', 'Arroz parboilizado, feijão preto e carne moída', 'Prato completo para almoço ou jantar.', 1, 15, 'easy', array['lunch','dinner'], array['brasileiro','refeicao-completa'], '["Aqueça os ingredientes separadamente.","Monte o prato e ajuste os temperos sem exagerar no sal."]'::jsonb, true)
    returning id into v_recipe_id;
    insert into public.nutrition_recipe_items (recipe_id, food_id, grams, position)
    select v_recipe_id, id, grams, position from (
      select id, 120::numeric grams, 0 position from public.foods where external_source='usda_fdc' and external_id='169708'
      union all select id, 100, 1 from public.foods where external_source='usda_fdc' and external_id='173735'
      union all select id, 100, 2 from public.foods where external_source='usda_fdc' and external_id='171795'
    ) food;
  end if;

  if not exists (select 1 from public.nutrition_recipes where name = 'Iogurte com mamão e aveia' and source = 'global') then
    insert into public.nutrition_recipes (owner_user_id, source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified)
    values (null, 'global', 'Iogurte com mamão e aveia', 'Lanche rápido, cremoso e com fibras.', 1, 5, 'easy', array['breakfast','snack','supper'], array['rapido','fibras'], '["Corte o mamão.","Misture com o iogurte e finalize com aveia."]'::jsonb, true)
    returning id into v_recipe_id;
    insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position)
    select v_recipe_id, id, quantity, position from (
      select id, 1::numeric quantity, 0 position from public.foods where name='Iogurte natural' and source='global' limit 1
    ) food;
    insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position)
    select v_recipe_id, id, 1, 1 from public.foods where name='Mamão papaia' and source='global' limit 1;
    insert into public.nutrition_recipe_items (recipe_id, food_id, quantity, position)
    select v_recipe_id, id, 1, 2 from public.foods where name='Aveia em flocos' and source='global' limit 1;
  end if;
end;
$$;
