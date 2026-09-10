-- User-controlled Calendar export, conservative auto-sync and idempotent
-- Google-event -> personalized reminder conversion.

alter table public.google_calendar_connections
  alter column sync_enabled set default false,
  add column sync_activities boolean not null default false,
  add column sync_routines boolean not null default false,
  add column sync_workout boolean not null default false,
  add column sync_reminders boolean not null default false,
  add column reauthorization_required boolean not null default false;

-- Preserve categories that V1 users already exported without opting new
-- connections into a bulk export.
update public.google_calendar_connections connection
set
  sync_activities = exists (
    select 1 from public.google_calendar_event_links link
    where link.user_id = connection.user_id and link.source_type = 'activity'
      and link.deleted_at is null
  ),
  sync_routines = exists (
    select 1 from public.google_calendar_event_links link
    where link.user_id = connection.user_id and link.source_type = 'routine'
      and link.deleted_at is null
  ),
  sync_workout = exists (
    select 1 from public.google_calendar_event_links link
    where link.user_id = connection.user_id and link.source_type = 'workout'
      and link.deleted_at is null
  ),
  sync_reminders = exists (
    select 1 from public.google_calendar_event_links link
    where link.user_id = connection.user_id and link.source_type = 'reminder'
      and link.deleted_at is null
  );

alter table public.google_calendar_imports
  drop constraint google_calendar_imports_converted_type_check,
  add constraint google_calendar_imports_converted_type_check
    check (converted_type is null or converted_type in ('activity', 'routine', 'reminder'));

drop function if exists public.convert_google_calendar_import(uuid, uuid, text, jsonb);

create function public.convert_google_calendar_import(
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
  reminder_id uuid;
  result_id uuid;
  normalized_schedule jsonb;
  reminder_schedule jsonb;
  reminder jsonb;
  now_iso text := to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if p_target not in ('activity', 'routine', 'reminder') then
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

  if not found then raise exception 'google_calendar_import_not_found'; end if;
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

  if p_target = 'reminder' then
    reminder_id := gen_random_uuid();
    reminder_schedule := case
      when normalized_schedule->>'kind' = 'once' then
        jsonb_build_object('kind', 'once', 'at', normalized_schedule->>'once_at')
      when normalized_schedule->>'kind' in ('daily', 'weekdays') then
        jsonb_build_object(
          'kind', 'recurring',
          'times', coalesce(normalized_schedule->'times', '["09:00"]'::jsonb),
          'weekdays', case
            when normalized_schedule->>'kind' = 'daily' then '[0,1,2,3,4,5,6]'::jsonb
            else coalesce(normalized_schedule->'weekdays', '[]'::jsonb)
          end
        )
      else jsonb_build_object(
        'kind', 'once',
        'at', coalesce(imported.starts_at, imported.all_day_date::timestamp + time '09:00')
      )
    end;
    reminder := jsonb_build_object(
      'version', 2,
      'id', reminder_id::text,
      'title', left(imported.title, 60),
      'message', left(coalesce(imported.description, 'Importado do Google Agenda.'), 160),
      'icon', 'alarm',
      'color', 'emerald',
      'sound', 'app_default',
      'schedule', reminder_schedule,
      'enabled', true,
      'createdAt', now_iso,
      'updatedAt', now_iso
    );
    update public.profiles
    set preferencias = jsonb_set(
      coalesce(preferencias, '{}'::jsonb),
      '{lembretes_personalizados}',
      coalesce(preferencias->'lembretes_personalizados', '[]'::jsonb) || jsonb_build_array(reminder),
      true
    )
    where id = p_user_id;
    if not found then raise exception 'profile_not_found'; end if;
    result_id := reminder_id;
  else
    insert into public.activities (user_id, name, category, icon, color, schedule)
    values (p_user_id, left(imported.title, 40), 'outro', 'calendar', 'emerald', normalized_schedule)
    returning id into activity_id;
    result_id := activity_id;

    if p_target = 'routine' then
      insert into public.routines (user_id, name, icon, color, schedule)
      values (p_user_id, left(imported.title, 40), 'calendar', 'emerald', normalized_schedule)
      returning id into routine_id;
      insert into public.routine_items (routine_id, activity_id, position)
      values (routine_id, activity_id, 0);
      result_id := routine_id;
    end if;
  end if;

  update public.google_calendar_imports
  set status = 'converted', converted_type = p_target,
      converted_id = result_id, updated_at = now()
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
