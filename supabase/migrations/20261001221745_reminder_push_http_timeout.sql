-- Match the dispatcher runtime budget instead of pg_net's short default.
-- Do not invoke the dispatcher here: the existing cron keeps its schedule.
create or replace function private.invoke_reminder_push_dispatch()
returns void
language plpgsql
security definer
set search_path = pg_catalog, private, extensions, vault, public
as $$
declare
  cron_secret text;
  cron_url text;
begin
  select ds.decrypted_secret
  into cron_secret
  from vault.decrypted_secrets ds
  where ds.name = 'evolyn_cron_secret'
  limit 1;

  select ds.decrypted_secret
  into cron_url
  from vault.decrypted_secrets ds
  where ds.name = 'evolyn_reminder_cron_url'
  limit 1;

  if coalesce(cron_secret, '') = '' or coalesce(cron_url, '') = '' then
    raise log 'evolyn reminder push cron skipped: configure vault secrets evolyn_cron_secret and evolyn_reminder_cron_url';
    return;
  end if;

  perform net.http_post(
    url := cron_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || cron_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;

revoke all on function private.invoke_reminder_push_dispatch() from public, anon, authenticated;
grant execute on function private.invoke_reminder_push_dispatch() to postgres;
