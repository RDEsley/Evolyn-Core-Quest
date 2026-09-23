-- Update only submitted profile fields and merge preference keys atomically.
create or replace function public.upsert_nutrition_profile_patch(
  p_user_id uuid,
  p_patch jsonb
)
returns setof public.nutrition_profiles
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_patch jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if jsonb_typeof(v_patch) <> 'object' then
    raise exception 'invalid_profile_patch';
  end if;
  if v_patch ? 'preferences' and jsonb_typeof(v_patch -> 'preferences') <> 'object' then
    raise exception 'invalid_preferences_patch';
  end if;

  return query
  insert into public.nutrition_profiles as current_profile (
    user_id,
    goal,
    target_mode,
    calorie_target,
    protein_target_g,
    carbs_target_g,
    fat_target_g,
    activity_factor,
    setup_completed_at,
    preferences
  ) values (
    p_user_id,
    coalesce(v_patch ->> 'goal', 'track'),
    coalesce(v_patch ->> 'target_mode', 'none'),
    (v_patch ->> 'calorie_target')::integer,
    (v_patch ->> 'protein_target_g')::numeric,
    (v_patch ->> 'carbs_target_g')::numeric,
    (v_patch ->> 'fat_target_g')::numeric,
    (v_patch ->> 'activity_factor')::numeric,
    (v_patch ->> 'setup_completed_at')::timestamptz,
    coalesce(v_patch -> 'preferences', '{}'::jsonb)
  )
  on conflict (user_id) do update set
    goal = case when v_patch ? 'goal' then excluded.goal else current_profile.goal end,
    target_mode = case when v_patch ? 'target_mode' then excluded.target_mode else current_profile.target_mode end,
    calorie_target = case when v_patch ? 'calorie_target' then excluded.calorie_target else current_profile.calorie_target end,
    protein_target_g = case when v_patch ? 'protein_target_g' then excluded.protein_target_g else current_profile.protein_target_g end,
    carbs_target_g = case when v_patch ? 'carbs_target_g' then excluded.carbs_target_g else current_profile.carbs_target_g end,
    fat_target_g = case when v_patch ? 'fat_target_g' then excluded.fat_target_g else current_profile.fat_target_g end,
    activity_factor = case when v_patch ? 'activity_factor' then excluded.activity_factor else current_profile.activity_factor end,
    setup_completed_at = case when v_patch ? 'setup_completed_at' then excluded.setup_completed_at else current_profile.setup_completed_at end,
    preferences = case
      when v_patch ? 'preferences' then current_profile.preferences || excluded.preferences
      else current_profile.preferences
    end
  returning current_profile.*;
end;
$$;

revoke all on function public.upsert_nutrition_profile_patch(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.upsert_nutrition_profile_patch(uuid, jsonb) to service_role;
