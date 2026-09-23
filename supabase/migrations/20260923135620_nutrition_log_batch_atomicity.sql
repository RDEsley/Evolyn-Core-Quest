-- Make batch log insertion, skipped-slot cleanup, and the idempotency receipt one commit.
create or replace function public.create_nutrition_log_batch_atomic(
  p_user_id uuid,
  p_idempotency_key text,
  p_request_hash text,
  p_rows jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_request public.nutrition_log_batch_idempotency%rowtype;
  v_day_key date;
  v_meal_type text;
  v_logs jsonb;
  v_response jsonb;
begin
  if p_user_id is null
    or p_idempotency_key is null
    or char_length(p_idempotency_key) not between 1 and 80
    or p_request_hash is null
    or char_length(p_request_hash) <> 64
    or jsonb_typeof(p_rows) <> 'array'
    or jsonb_array_length(p_rows) not between 1 and 40 then
    raise exception using errcode = '22023', message = 'invalid_nutrition_batch';
  end if;

  select * into v_request
  from public.nutrition_log_batch_idempotency
  where user_id = p_user_id and idempotency_key = p_idempotency_key
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'nutrition_batch_reservation_not_found';
  end if;
  if v_request.request_hash <> p_request_hash then
    raise exception using errcode = '23505', message = 'nutrition_batch_idempotency_conflict';
  end if;
  if v_request.status = 'completed' then
    return v_request.response;
  end if;
  if v_request.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'nutrition_batch_not_pending';
  end if;

  select (p_rows -> 0 ->> 'day_key')::date, p_rows -> 0 ->> 'meal_type'
    into v_day_key, v_meal_type;
  if v_day_key is null or v_meal_type not in ('breakfast', 'lunch', 'snack', 'dinner', 'supper', 'other')
    or exists (
      select 1
      from jsonb_to_recordset(p_rows) as x(user_id uuid, day_key date, meal_type text)
      where x.user_id is distinct from p_user_id
        or x.day_key is distinct from v_day_key
        or x.meal_type is distinct from v_meal_type
    ) then
    raise exception using errcode = '22023', message = 'invalid_nutrition_batch_rows';
  end if;

  with inserted as (
    insert into public.food_logs (
      user_id, food_id, food_name_snapshot, serving_description_snapshot,
      serving_grams_snapshot, meal_type, quantity, grams, calories,
      protein_g, carbs_g, fat_g, fiber_g, day_key, eaten_at, note
    )
    select
      x.user_id, x.food_id, x.food_name_snapshot, x.serving_description_snapshot,
      x.serving_grams_snapshot, x.meal_type, x.quantity, x.grams, x.calories,
      x.protein_g, x.carbs_g, x.fat_g, x.fiber_g, x.day_key, x.eaten_at, x.note
    from jsonb_to_recordset(p_rows) as x(
      user_id uuid,
      food_id uuid,
      food_name_snapshot text,
      serving_description_snapshot text,
      serving_grams_snapshot numeric,
      meal_type text,
      quantity numeric,
      grams numeric,
      calories numeric,
      protein_g numeric,
      carbs_g numeric,
      fat_g numeric,
      fiber_g numeric,
      day_key date,
      eaten_at timestamptz,
      note text
    )
    returning *
  )
  select coalesce(jsonb_agg(to_jsonb(inserted) order by inserted.eaten_at, inserted.id), '[]'::jsonb)
    into v_logs
  from inserted;

  delete from public.nutrition_daily_meal_states
  where user_id = p_user_id and day_key = v_day_key and meal_type = v_meal_type;

  v_response := jsonb_build_object('logs', v_logs, 'idempotency_key', p_idempotency_key);
  update public.nutrition_log_batch_idempotency
  set status = 'completed', response = v_response, updated_at = now()
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  return v_response;
end;
$$;

revoke all on function public.create_nutrition_log_batch_atomic(uuid, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_nutrition_log_batch_atomic(uuid, text, text, jsonb)
  to service_role;
