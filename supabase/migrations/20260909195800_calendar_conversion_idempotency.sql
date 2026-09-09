-- Convert imported Google events into Evolyn planning in one transaction.
-- The row lock makes retries and concurrent requests return the first result.

create or replace function public.convert_google_calendar_import(
  p_user_id uuid,
  p_import_id uuid,
  p_target text,
  p_schedule jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  imported public.google_calendar_imports%rowtype;
  activity_id uuid;
  routine_id uuid;
  result_id uuid;
  normalized_schedule jsonb;
begin
  if p_target not in ('activity', 'routine') then
    raise exception 'invalid_google_calendar_conversion_target';
  end if;

  normalized_schedule := case
    when jsonb_typeof(p_schedule) = 'object' then p_schedule
    else '{"kind":"unscheduled","weekdays":[],"times":[]}'::jsonb
  end;

  select * into imported
  from public.google_calendar_imports
  where id = p_import_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'google_calendar_import_not_found';
  end if;

  if imported.status = 'converted' then
    return jsonb_build_object(
      'type', imported.converted_type,
      'id', imported.converted_id,
      'already_converted', true
    );
  end if;

  if imported.status <> 'suggested' then
    raise exception 'google_calendar_import_not_available';
  end if;

  insert into public.activities (
    user_id,
    name,
    category,
    icon,
    color,
    schedule
  ) values (
    p_user_id,
    left(imported.title, 40),
    'outro',
    'calendar',
    'emerald',
    normalized_schedule
  ) returning id into activity_id;

  result_id := activity_id;
  if p_target = 'routine' then
    insert into public.routines (
      user_id,
      name,
      icon,
      color,
      schedule
    ) values (
      p_user_id,
      left(imported.title, 40),
      'calendar',
      'emerald',
      normalized_schedule
    ) returning id into routine_id;

    insert into public.routine_items (routine_id, activity_id, position)
    values (routine_id, activity_id, 0);
    result_id := routine_id;
  end if;

  update public.google_calendar_imports
  set
    status = 'converted',
    converted_type = p_target,
    converted_id = result_id,
    updated_at = now()
  where id = p_import_id and user_id = p_user_id;

  return jsonb_build_object(
    'type', p_target,
    'id', result_id,
    'activity_id', activity_id,
    'already_converted', false
  );
end;
$$;

revoke all on function public.convert_google_calendar_import(uuid, uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.convert_google_calendar_import(uuid, uuid, text, jsonb)
  to service_role;
