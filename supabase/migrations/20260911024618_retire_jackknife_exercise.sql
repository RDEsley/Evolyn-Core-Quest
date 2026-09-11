-- V-Ups is the canonical advanced trunk-and-hip flexion exercise. Keep the
-- retired Jackknife row so completed workout snapshots and foreign keys remain readable.
update public.exercises
set ativo = false,
    updated_at = now()
where slug = 'jackknife-sit-up'
  and ativo = true;

with affected as (
  select
    preset.id,
    exists (
      select 1
      from jsonb_array_elements(preset.exercicios) as exercise
      where exercise ->> 'slug' = 'v-ups'
    ) as already_has_v_ups
  from public.workout_presets as preset
  where exists (
    select 1
    from jsonb_array_elements(preset.exercicios) as exercise
    where exercise ->> 'slug' = 'jackknife-sit-up'
  )
), rewritten as (
  select
    preset.id,
    coalesce(
      jsonb_agg(
        case
          when exercise.value ->> 'slug' = 'jackknife-sit-up'
            then jsonb_set(exercise.value, '{slug}', to_jsonb('v-ups'::text))
          else exercise.value
        end
        order by exercise.ordinality
      ) filter (
        where not (
          exercise.value ->> 'slug' = 'jackknife-sit-up'
          and affected.already_has_v_ups
        )
      ),
      '[]'::jsonb
    ) as exercicios
  from affected
  join public.workout_presets as preset on preset.id = affected.id
  cross join lateral jsonb_array_elements(preset.exercicios) with ordinality as exercise(value, ordinality)
  group by preset.id, affected.already_has_v_ups
)
update public.workout_presets as preset
set exercicios = rewritten.exercicios,
    updated_at = now()
from rewritten
where preset.id = rewritten.id;
