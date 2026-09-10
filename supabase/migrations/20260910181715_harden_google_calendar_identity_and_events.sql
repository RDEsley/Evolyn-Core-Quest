alter table public.google_calendar_connections
  add column google_account_sub text;

alter table public.google_calendar_event_links
  add column event_generation integer not null default 0,
  add constraint google_calendar_event_links_generation_check
    check (event_generation >= 0);

create or replace function public.replace_google_calendar_connection_identity(
  p_user_id uuid,
  p_google_account_sub text,
  p_google_account_email text,
  p_encrypted_refresh_token text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  existing public.google_calendar_connections%rowtype;
  account_changed boolean := false;
  now_at timestamptz := now();
begin
  if nullif(trim(p_google_account_sub), '') is null
    or nullif(trim(p_google_account_email), '') is null
    or nullif(trim(p_encrypted_refresh_token), '') is null then
    raise exception 'invalid_google_calendar_identity';
  end if;

  select * into existing
  from public.google_calendar_connections
  where user_id = p_user_id
  for update;

  if found then
    account_changed := case
      when existing.google_account_sub is not null
        then existing.google_account_sub <> p_google_account_sub
      else lower(existing.google_account_email) <> lower(p_google_account_email)
    end;
  end if;

  if account_changed then
    -- These rows belong to the previous Google identity. Do not attempt a
    -- remote delete with credentials from the newly connected account.
    delete from public.google_calendar_imports where user_id = p_user_id;
    delete from public.google_calendar_event_links where user_id = p_user_id;
  end if;

  insert into public.google_calendar_connections (
    user_id,
    google_account_sub,
    google_account_email,
    encrypted_refresh_token,
    selected_calendar_id,
    selected_calendar_name,
    next_sync_token,
    sync_enabled,
    sync_activities,
    sync_routines,
    sync_workout,
    sync_reminders,
    reauthorization_required,
    connected_at,
    updated_at
  ) values (
    p_user_id,
    p_google_account_sub,
    p_google_account_email,
    p_encrypted_refresh_token,
    null,
    null,
    null,
    false,
    false,
    false,
    false,
    false,
    false,
    now_at,
    now_at
  )
  on conflict (user_id) do update set
    google_account_sub = excluded.google_account_sub,
    google_account_email = excluded.google_account_email,
    encrypted_refresh_token = excluded.encrypted_refresh_token,
    selected_calendar_id = case
      when account_changed then null
      else google_calendar_connections.selected_calendar_id
    end,
    selected_calendar_name = case
      when account_changed then null
      else google_calendar_connections.selected_calendar_name
    end,
    next_sync_token = null,
    reauthorization_required = false,
    connected_at = now_at,
    updated_at = now_at;

  return account_changed;
end;
$$;

revoke all on function public.replace_google_calendar_connection_identity(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.replace_google_calendar_connection_identity(uuid, text, text, text)
  to service_role;
