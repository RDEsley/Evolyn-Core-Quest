-- Read-only production invariants. No repair or mutation.
-- The persisted lifetime XP field is gamificacao.nivel_xp (not xp_total).
select jsonb_build_object(
  'activity_duplicate', (select count(*) from (
    select user_id, client_completion_id from public.activity_logs
    where client_completion_id is not null group by 1, 2 having count(*) > 1
  ) x),
  'growth_claim_duplicate', (select count(*) from (
    select user_plant_id, reward_day from public.plant_growth_reward_claims
    group by 1, 2 having count(*) > 1
  ) x),
  'plant_equipped', (select count(*) from (
    select user_id from public.user_plants group by user_id
    having count(*) filter (where equipped) <> 1
  ) x),
  'saved_workouts', (select count(*) from public.profiles
    where jsonb_typeof(dados_salvos->'treinos_salvos') = 'array'
      and jsonb_array_length(dados_salvos->'treinos_salvos') > saved_workout_slots),
  'activity_points', (select count(*) from public.profiles
    where coalesce((xp_diario->>'activity_pontos_hoje')::numeric, 0) not between 0 and 100),
  'today_activity_note_xp', (select count(*) from public.profiles
    where xp_diario->>'data_reset' = to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')
      and coalesce((xp_diario->>'activity_ganho_hoje')::numeric, 0) not between 0 and 500),
  'negative_xp', (select count(*) from public.profiles
    where coalesce((gamificacao->>'nivel_xp')::numeric, 0) < 0),
  'daily_gift', (select count(*) from public.daily_reward_claims
    where claimed_at is not null and reward_payload is null),
  'skipped_log', (select count(*) from public.nutrition_daily_meal_states s
    where s.status = 'skipped' and exists (
      select 1 from public.food_logs f where f.user_id = s.user_id
        and f.day_key = s.day_key and f.meal_type = s.meal_type
    )),
  'push_duplicate', (select count(*) from (
    select endpoint from public.push_subscriptions group by endpoint having count(*) > 1
  ) x),
  'gift_state', (select count(*) from public.plant_gifts
    where (status = 'pending' and (claimed_at is not null or claim_receipt is not null))
       or (status = 'claimed' and (claimed_at is null or reward_payload is null or claim_receipt is null)))
) as invariants;
