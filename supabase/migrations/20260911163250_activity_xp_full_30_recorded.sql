-- Economy 2.0: conclusão full de atividade 25 → 30 XP (teto diário 250 permanece).
-- Copia a assinatura/corpo atuais e altera apenas o valor base full.

-- Production recorded this version as a no-op after manual application; keep the full SQL for fresh databases.
create or replace function public.complete_activity_atomic(
  p_user_id uuid,
  p_activity_id uuid,
  p_client_completion_id uuid,
  p_kind text,
  p_day_key date,
  p_completed_at timestamptz,
  p_occurrence_key text,
  p_routine_id uuid,
  p_metrics jsonb,
  p_note text,
  p_duration_min integer,
  p_value numeric,
  p_source text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_activity public.activities%rowtype;
  v_existing public.activity_logs%rowtype;
  v_log public.activity_logs%rowtype;
  v_xp_day jsonb;
  v_used integer;
  v_base integer;
  v_bonus integer := 0;
  v_awarded integer;
  v_metrics jsonb := coalesce(p_metrics, '{}'::jsonb);
  v_grant jsonb;
begin
  if p_kind not in ('full', 'minimum') or p_source not in ('quick', 'routine') then
    raise exception using errcode = 'P0001', message = 'invalid_activity_completion';
  end if;
  select * into v_activity from public.activities
  where id = p_activity_id and user_id = p_user_id and archived_at is null;
  if not found then raise exception using errcode = 'P0002', message = 'activity_not_found'; end if;
  select coalesce(xp_diario, '{}'::jsonb) into v_xp_day from public.profiles
  where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  select * into v_existing from public.activity_logs
  where user_id = p_user_id and client_completion_id = p_client_completion_id;
  if found then return jsonb_build_object('status', 'duplicate', 'log', to_jsonb(v_existing)); end if;

  v_base := case when exists (
    select 1 from public.activity_logs where user_id = p_user_id and activity_id = p_activity_id and day_key = p_day_key
  ) then 0 when p_kind = 'minimum' then 10 else 30 end;

  if p_routine_id is not null then
    if not exists (
      select 1 from public.routines r join public.routine_items ri on ri.routine_id = r.id
      where r.id = p_routine_id and r.user_id = p_user_id and r.archived_at is null and ri.activity_id = p_activity_id
    ) then raise exception using errcode = 'P0002', message = 'routine_not_found'; end if;
    if exists (
      select 1 from public.routine_items ri
      left join public.activities a on a.id = ri.activity_id and a.user_id = p_user_id and a.archived_at is null
      where ri.routine_id = p_routine_id and a.id is null
    ) then raise exception using errcode = 'P0002', message = 'routine_not_runnable'; end if;
    if not exists (
      select 1 from public.routine_items ri
      join public.activities a on a.id = ri.activity_id and a.user_id = p_user_id and a.archived_at is null
      where ri.routine_id = p_routine_id and ri.activity_id <> p_activity_id
        and not exists (
          select 1 from public.activity_logs l where l.user_id = p_user_id and l.routine_id = p_routine_id
            and l.activity_id = ri.activity_id and l.day_key = p_day_key
        )
    ) and not exists (
      select 1 from public.activity_logs l where l.user_id = p_user_id and l.routine_id = p_routine_id
        and l.day_key = p_day_key and coalesce((l.metrics->>'routine_bonus_xp')::integer, 0) > 0
    ) then
      v_bonus := 10;
    end if;
  end if;

  if coalesce(v_xp_day->>'data_reset', '') <> p_day_key::text then v_used := 0;
  else v_used := greatest(0, coalesce((v_xp_day->>'activity_ganho_hoje')::integer, 0)); end if;
  v_awarded := least(v_base + v_bonus, greatest(0, 250 - v_used));
  v_bonus := least(v_bonus, greatest(0, v_awarded - v_base));
  if v_bonus > 0 then
    v_metrics := jsonb_set(v_metrics, '{routine_bonus_xp}', to_jsonb(v_bonus), true);
  else
    v_metrics := v_metrics - 'routine_bonus_xp';
  end if;

  insert into public.activity_logs (
    user_id, activity_id, activity_name_snapshot, routine_id, day_key, completed_at,
    kind, occurrence_key, client_completion_id, metrics, note, duration_min, value,
    xp_awarded, leaves_awarded, source
  ) values (
    p_user_id, p_activity_id, v_activity.name, p_routine_id, p_day_key, p_completed_at,
    p_kind, p_occurrence_key, p_client_completion_id, v_metrics, p_note, p_duration_min,
    p_value, v_awarded, 0, p_source
  ) returning * into v_log;

  v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_awarded, v_awarded, 0, 0, 0, 0, null);
  return jsonb_build_object('status', 'awarded', 'log', to_jsonb(v_log), 'xp', v_awarded,
    'routine_bonus_xp', v_bonus, 'first_of_day', v_base > 0, 'grant', v_grant);
end;
$$;

revoke all on function public.complete_activity_atomic(uuid, uuid, uuid, text, date, timestamptz, text, uuid, jsonb, text, integer, numeric, text) from public, anon, authenticated;
grant execute on function public.complete_activity_atomic(uuid, uuid, uuid, text, date, timestamptz, text, uuid, jsonb, text, integer, numeric, text) to service_role;
