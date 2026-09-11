-- Transferência atômica de ownership de push endpoint (um dono global).
create or replace function public.upsert_push_subscription_atomic(
  p_user_id uuid,
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_time_zone text default 'America/Sao_Paulo'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_owner uuid;
  v_tz text := coalesce(nullif(trim(p_time_zone), ''), 'America/Sao_Paulo');
begin
  if p_endpoint is null or length(trim(p_endpoint)) = 0 then
    raise exception 'endpoint_required';
  end if;

  -- Serializa por endpoint na transação (evita intercalação SELECT/DELETE/INSERT).
  perform pg_advisory_xact_lock(hashtextextended(p_endpoint, 0));

  select id, user_id into v_id, v_owner
  from public.push_subscriptions
  where endpoint = p_endpoint
  for update;

  if found then
    if v_owner is distinct from p_user_id then
      -- Troca de dono: apaga row (CASCADE limpa push_delivery_log) e recria.
      delete from public.push_subscriptions where id = v_id;
      insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, time_zone, atualizada_em)
      values (p_user_id, p_endpoint, p_p256dh, p_auth, v_tz, now())
      returning id into v_id;
    else
      update public.push_subscriptions
      set p256dh = p_p256dh,
          auth = p_auth,
          time_zone = v_tz,
          atualizada_em = now()
      where id = v_id;
    end if;
  else
    insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, time_zone, atualizada_em)
    values (p_user_id, p_endpoint, p_p256dh, p_auth, v_tz, now())
    returning id into v_id;
  end if;

  return v_id;
end;
$$;

revoke all on function public.upsert_push_subscription_atomic(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.upsert_push_subscription_atomic(uuid, text, text, text, text) to service_role;
