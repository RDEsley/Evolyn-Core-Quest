-- Confirm only the delivered occurrence while preserving concurrent preference edits.
create or replace function public.acknowledge_personal_reminder_delivery(
  p_user_id uuid,
  p_reminder_id text,
  p_scheduled_at text,
  p_delivered_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_preferences jsonb;
  v_reminders jsonb;
  v_changed boolean;
begin
  if p_user_id is null or coalesce(p_reminder_id, '') = ''
    or coalesce(p_scheduled_at, '') = '' or p_delivered_at is null then
    return false;
  end if;

  select profile.preferencias
  into v_preferences
  from public.profiles as profile
  where profile.id = p_user_id
  for update;

  if not found or jsonb_typeof(v_preferences -> 'lembretes_personalizados') is distinct from 'array' then
    return false;
  end if;

  select
    coalesce(bool_or(entry.should_disable), false),
    jsonb_agg(
      case when entry.should_disable then
        entry.reminder || jsonb_build_object('enabled', false, 'updatedAt', p_delivered_at)
      else entry.reminder end
      order by entry.ordinality
    )
  into v_changed, v_reminders
  from (
    select reminder, ordinality,
      reminder ->> 'id' = p_reminder_id
      and reminder -> 'enabled' = 'true'::jsonb
      and reminder -> 'schedule' ->> 'kind' = 'once'
      and reminder -> 'schedule' ->> 'at' = p_scheduled_at as should_disable
    from jsonb_array_elements(v_preferences -> 'lembretes_personalizados')
      with ordinality as items(reminder, ordinality)
  ) as entry;

  if not v_changed then
    return false;
  end if;

  update public.profiles
  set preferencias = jsonb_set(v_preferences, '{lembretes_personalizados}', v_reminders)
  where id = p_user_id;
  return true;
end;
$$;

revoke all on function public.acknowledge_personal_reminder_delivery(uuid, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.acknowledge_personal_reminder_delivery(uuid, text, text, timestamptz)
  to service_role;
