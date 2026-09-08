-- PR A: authoritative active-day status, atomic Frozen protection and shop purchase.

create or replace function public.record_valid_daily_action_with_status(
  p_user_id uuid,
  p_source text,
  p_at timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_day date := (p_at at time zone 'America/Sao_Paulo')::date;
  v_row public.active_days;
  v_affected integer := 0;
  v_created boolean := false;
  v_source_added boolean := false;
begin
  insert into public.active_days (user_id, day_key, first_source, sources, first_at)
  values (p_user_id, v_day, p_source, array[p_source], p_at)
  on conflict (user_id, day_key) do nothing
  returning * into v_row;
  get diagnostics v_affected = row_count;

  if v_affected = 1 then
    v_created := true;
    v_source_added := true;
  else
    update public.active_days
    set sources = sources || p_source
    where user_id = p_user_id
      and day_key = v_day
      and not (sources @> array[p_source])
    returning * into v_row;
    get diagnostics v_affected = row_count;
    v_source_added := v_affected = 1;

    if v_affected = 0 then
      select * into v_row
      from public.active_days
      where user_id = p_user_id and day_key = v_day;
    end if;
  end if;

  return jsonb_build_object(
    'day', to_jsonb(v_row),
    'created_day', v_created,
    'source_added', v_source_added
  );
end;
$$;

create or replace function public.apply_streak_freeze_protection_atomic(
  p_user_id uuid,
  p_today date
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_gam jsonb;
  v_pref jsonb;
  v_inv jsonb;
  v_items jsonb;
  v_frozen_dates text[];
  v_missing_dates text[] := array[]::text[];
  v_cursor date := p_today - 1;
  v_inventory_count integer := 0;
  v_remaining integer;
  v_bridge_found boolean := false;
  v_current integer := 0;
  v_preserved integer := 0;
  v_previous integer := 0;
  v_guard integer;
begin
  select
    coalesce(gamificacao, '{}'::jsonb),
    coalesce(preferencias, '{}'::jsonb),
    coalesce(inventario, '{"itens":[]}'::jsonb)
  into v_gam, v_pref, v_inv
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  v_previous := greatest(0, coalesce((v_gam->>'streak_atual')::integer, 0));
  if coalesce((v_pref->>'frozen_streak_auto_usar')::boolean, true) = false then
    return jsonb_build_object('status', 'opt_out', 'consumed', 0, 'previous_streak', v_previous);
  end if;

  select coalesce(array_agg(value order by value), array[]::text[])
  into v_frozen_dates
  from jsonb_array_elements_text(coalesce(v_gam->'streak_congelamentos', '[]'::jsonb));

  select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
  into v_inventory_count
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' in ('frozen_streak', 'energy_drink');

  if v_inventory_count <= 0
    or exists (select 1 from public.active_days where user_id = p_user_id and day_key = p_today - 1)
  then
    return jsonb_build_object('status', 'not_needed', 'consumed', 0, 'previous_streak', v_previous);
  end if;

  for v_guard in 1..365 loop
    if exists (select 1 from public.active_days where user_id = p_user_id and day_key = v_cursor) then
      v_bridge_found := true;
      exit;
    end if;
    if v_cursor::text = any(v_frozen_dates) then
      v_cursor := v_cursor - 1;
      continue;
    end if;
    v_missing_dates := array_append(v_missing_dates, v_cursor::text);
    if cardinality(v_missing_dates) > v_inventory_count then
      return jsonb_build_object('status', 'insufficient', 'consumed', 0, 'previous_streak', v_previous);
    end if;
    v_cursor := v_cursor - 1;
  end loop;

  if not v_bridge_found or cardinality(v_missing_dates) = 0 then
    return jsonb_build_object('status', 'not_needed', 'consumed', 0, 'previous_streak', v_previous);
  end if;

  v_frozen_dates := array(select distinct value from unnest(v_frozen_dates || v_missing_dates) value order by value);
  v_remaining := v_inventory_count - cardinality(v_missing_dates);
  select coalesce(jsonb_agg(item), '[]'::jsonb)
  into v_items
  from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
  where item->>'item_id' not in ('frozen_streak', 'energy_drink');
  if v_remaining > 0 then
    v_items := v_items || jsonb_build_array(
      jsonb_build_object('item_id', 'frozen_streak', 'quantidade', v_remaining)
    );
  end if;
  v_inv := jsonb_set(v_inv, '{itens}', v_items, true);

  v_cursor := case
    when exists (select 1 from public.active_days where user_id = p_user_id and day_key = p_today)
      or p_today::text = any(v_frozen_dates) then p_today
    else p_today - 1
  end;
  for v_guard in 1..366 loop
    if exists (select 1 from public.active_days where user_id = p_user_id and day_key = v_cursor) then
      v_current := v_current + 1;
    elsif not (v_cursor::text = any(v_frozen_dates)) then
      exit;
    end if;
    v_cursor := v_cursor - 1;
  end loop;

  v_cursor := p_today - 1;
  for v_guard in 1..366 loop
    if exists (select 1 from public.active_days where user_id = p_user_id and day_key = v_cursor) then
      v_preserved := v_preserved + 1;
    elsif not (v_cursor::text = any(v_frozen_dates)) then
      exit;
    end if;
    v_cursor := v_cursor - 1;
  end loop;

  v_gam := jsonb_set(v_gam, '{streak_congelamentos}', to_jsonb(v_frozen_dates), true);
  v_gam := jsonb_set(v_gam, '{streak_atual}', to_jsonb(v_current), true);
  v_gam := jsonb_set(
    v_gam,
    '{streak_maior}',
    to_jsonb(greatest(coalesce((v_gam->>'streak_maior')::integer, 0), v_current)),
    true
  );
  v_gam := jsonb_set(v_gam, '{streak_freeze_notice_pending}', 'true'::jsonb, true);
  v_gam := jsonb_set(
    v_gam,
    '{streak_freeze_notice}',
    jsonb_build_object(
      'frozen_days', to_jsonb(v_missing_dates),
      'streak_atual', v_preserved,
      'preserved_streak', v_preserved
    ),
    true
  );

  update public.profiles
  set gamificacao = v_gam, inventario = v_inv, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object(
    'status', 'protected',
    'consumed', cardinality(v_missing_dates),
    'frozen_days', to_jsonb(v_missing_dates),
    'previous_streak', v_previous,
    'preserved_streak', v_preserved,
    'streak_atual', v_current,
    'gamificacao', v_gam,
    'inventario', v_inv
  );
end;
$$;

create or replace function public.purchase_shop_item_atomic(
  p_user_id uuid,
  p_item_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_cos jsonb;
  v_price integer;
  v_balance integer;
begin
  v_price := case p_item_id
    when 'som_pop' then 1
    when 'som_retro' then 3
    when 'som_pixel' then 6
    when 'som_metal' then 6
    when 'som_epico' then 9
    when 'som_bolha' then 2
    when 'som_treino' then 4
    when 'som_boss' then 7
    when 'som_noturno' then 7
    when 'som_vitoria' then 10
    else null
  end;
  if v_price is null then
    raise exception using errcode = 'P0001', message = 'shop_item_not_for_sale';
  end if;

  select coalesce(cosmeticos, '{}'::jsonb)
  into v_cos
  from public.profiles
  where id = p_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  if exists (
    select 1 from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id)
    where owned.id = p_item_id
  ) then
    return jsonb_build_object(
      'status', 'already_owned', 'item_id', p_item_id,
      'spent', 0, 'balance_after', greatest(0, coalesce((v_cos->>'moedas')::integer, 0))
    );
  end if;

  v_balance := greatest(0, coalesce((v_cos->>'moedas')::integer, 0));
  if v_balance < v_price then
    raise exception using errcode = 'P0001', message = 'insufficient_leaves';
  end if;

  v_balance := v_balance - v_price;
  v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_balance), true);
  v_cos := jsonb_set(
    v_cos,
    '{desbloqueados}',
    coalesce(v_cos->'desbloqueados', '[]'::jsonb) || jsonb_build_array(p_item_id),
    true
  );
  update public.profiles set cosmeticos = v_cos, updated_at = now() where id = p_user_id;

  return jsonb_build_object(
    'status', 'purchased', 'item_id', p_item_id,
    'spent', v_price, 'balance_after', v_balance, 'cosmeticos', v_cos
  );
end;
$$;

create or replace function public.redeem_public_gift_code_atomic(
  p_user_id uuid,
  p_code text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_cos jsonb;
  v_code text := lower(trim(p_code));
  v_grant jsonb;
begin
  if v_code not in ('abdoria', 'discord', 'hexa2026') then
    raise exception using errcode = 'P0001', message = 'gift_code_not_public';
  end if;
  select coalesce(cosmeticos, '{}'::jsonb) into v_cos
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;

  if exists (
    select 1 from jsonb_array_elements_text(coalesce(v_cos->'codigos_resgatados', '[]'::jsonb)) used(code)
    where used.code = v_code
  ) then
    return jsonb_build_object('status', 'already_redeemed', 'code', v_code);
  end if;
  v_cos := jsonb_set(
    v_cos,
    '{codigos_resgatados}',
    coalesce(v_cos->'codigos_resgatados', '[]'::jsonb) || jsonb_build_array(v_code),
    true
  );
  update public.profiles set cosmeticos = v_cos, updated_at = now() where id = p_user_id;

  if v_code = 'abdoria' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, null, 0, 0, 0, 999, 0, 0, null);
  elsif v_code = 'discord' then
    v_grant := public.evolyn_apply_economy_delta(
      p_user_id, null, 0, 0, 0, 1000, 1, 7, 'titulo_membro_familia'
    );
    update public.profiles
    set cosmeticos = jsonb_set(cosmeticos, '{titulo_equipado}', to_jsonb('titulo_membro_familia'::text), true),
      updated_at = now()
    where id = p_user_id;
  else
    v_grant := public.evolyn_apply_economy_delta(p_user_id, null, 0, 0, 0, 0, 0, 0, 'fundo_brasil');
  end if;

  return jsonb_build_object('status', 'redeemed', 'code', v_code, 'grant', v_grant);
end;
$$;

create or replace function public.recover_streak_atomic(
  p_user_id uuid,
  p_today date
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_gam jsonb;
  v_cos jsonb;
  v_offer jsonb;
  v_cost integer;
  v_days integer;
  v_balance integer;
  v_receipt jsonb;
begin
  select coalesce(gamificacao, '{}'::jsonb), coalesce(cosmeticos, '{}'::jsonb)
  into v_gam, v_cos from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  v_offer := v_gam->'streak_recovery_offer';
  if v_offer is null or v_offer = 'null'::jsonb then
    return jsonb_build_object('status', 'no_offer');
  end if;
  v_cost := greatest(0, coalesce((v_offer->>'custo_coins')::integer, 0));
  v_days := greatest(0, coalesce((v_offer->>'dias_perdidos')::integer, 0));
  v_balance := greatest(0, coalesce((v_cos->>'moedas')::integer, 0));
  if v_cost <= 0 or v_days <= 0 then
    raise exception using errcode = 'P0001', message = 'invalid_recovery_offer';
  end if;
  if v_balance < v_cost then
    raise exception using errcode = 'P0001', message = 'insufficient_leaves';
  end if;

  v_receipt := jsonb_build_object(
    'perdido_em', v_offer->>'perdido_em', 'dias_restaurados', v_days,
    'custo_coins', v_cost, 'recuperado_em', now()
  );
  v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_balance - v_cost), true);
  v_gam := jsonb_set(v_gam, '{streak_atual}', to_jsonb(v_days), true);
  v_gam := jsonb_set(v_gam, '{streak_maior}', to_jsonb(greatest(coalesce((v_gam->>'streak_maior')::integer, 0), v_days)), true);
  v_gam := jsonb_set(v_gam, '{streak_recovery_offer}', 'null'::jsonb, true);
  v_gam := jsonb_set(v_gam, '{streak_recovery_anchor}', jsonb_build_object('recovered_at', p_today, 'base_streak', v_days), true);
  v_gam := jsonb_set(v_gam, '{streak_recoveries}', coalesce(v_gam->'streak_recoveries', '[]'::jsonb) || jsonb_build_array(v_receipt), true);
  update public.profiles set gamificacao = v_gam, cosmeticos = v_cos, updated_at = now() where id = p_user_id;
  return jsonb_build_object(
    'status', 'recovered', 'streak_atual', v_days, 'spent', v_cost,
    'balance_after', v_balance - v_cost
  );
end;
$$;

create or replace function public.match_streak_record_atomic(
  p_user_id uuid,
  p_today date
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_gam jsonb;
  v_cos jsonb;
  v_current integer;
  v_record integer;
  v_balance integer;
  v_cost constant integer := 10000;
begin
  select coalesce(gamificacao, '{}'::jsonb), coalesce(cosmeticos, '{}'::jsonb)
  into v_gam, v_cos from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  v_current := greatest(0, coalesce((v_gam->>'streak_atual')::integer, 0));
  v_record := greatest(0, coalesce((v_gam->>'streak_maior')::integer, 0));
  if v_current >= v_record then return jsonb_build_object('status', 'already_at_record'); end if;
  v_balance := greatest(0, coalesce((v_cos->>'moedas')::integer, 0));
  if v_balance < v_cost then raise exception using errcode = 'P0001', message = 'insufficient_leaves'; end if;
  v_cos := jsonb_set(v_cos, '{moedas}', to_jsonb(v_balance - v_cost), true);
  v_gam := jsonb_set(v_gam, '{streak_atual}', to_jsonb(v_record), true);
  v_gam := jsonb_set(v_gam, '{streak_recovery_anchor}', jsonb_build_object('recovered_at', p_today, 'base_streak', v_record), true);
  v_gam := jsonb_set(v_gam, '{streak_recovery_offer}', 'null'::jsonb, true);
  update public.profiles set gamificacao = v_gam, cosmeticos = v_cos, updated_at = now() where id = p_user_id;
  return jsonb_build_object(
    'status', 'matched', 'streak_atual', v_record, 'spent', v_cost,
    'balance_after', v_balance - v_cost
  );
end;
$$;

-- Report only the portion of the routine bonus that actually fit under the daily cap.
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
  ) then 0 when p_kind = 'minimum' then 10 else 25 end;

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

revoke all on function public.record_valid_daily_action_with_status(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.apply_streak_freeze_protection_atomic(uuid, date) from public, anon, authenticated;
revoke all on function public.purchase_shop_item_atomic(uuid, text) from public, anon, authenticated;
revoke all on function public.redeem_public_gift_code_atomic(uuid, text) from public, anon, authenticated;
revoke all on function public.recover_streak_atomic(uuid, date) from public, anon, authenticated;
revoke all on function public.match_streak_record_atomic(uuid, date) from public, anon, authenticated;
revoke all on function public.complete_activity_atomic(uuid, uuid, uuid, text, date, timestamptz, text, uuid, jsonb, text, integer, numeric, text) from public, anon, authenticated;

grant execute on function public.record_valid_daily_action_with_status(uuid, text, timestamptz) to service_role;
grant execute on function public.apply_streak_freeze_protection_atomic(uuid, date) to service_role;
grant execute on function public.purchase_shop_item_atomic(uuid, text) to service_role;
grant execute on function public.redeem_public_gift_code_atomic(uuid, text) to service_role;
grant execute on function public.recover_streak_atomic(uuid, date) to service_role;
grant execute on function public.match_streak_record_atomic(uuid, date) to service_role;
grant execute on function public.complete_activity_atomic(uuid, uuid, uuid, text, date, timestamptz, text, uuid, jsonb, text, integer, numeric, text) to service_role;
