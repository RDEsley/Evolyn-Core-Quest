-- Garden collection v2. Applied migrations and persisted rewards are immutable.
-- Enable the catalog only after compatible API and client deployment.
create table public.plant_collection_config (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  version integer not null default 2,
  bonus_chances jsonb not null default '{"daily":1000,"nutrition":1000,"level":1000,"mega":3500,"growth":2000,"care":1000}'::jsonb
);
insert into public.plant_collection_config(id) values(true);
create table public.plant_collection_catalog (
  item_id text primary key,
  category text not null check(category in ('species','tree','ground','leaves','theme')),
  name text not null,
  description text not null,
  rarity text not null check(rarity in ('comum','raro','epico','lendario','mitico','secreto')),
  price integer not null check(price >= 0),
  colors jsonb not null,
  leaves_per_day numeric,
  enabled boolean not null default true,
  check((category = 'species' and leaves_per_day between 100 and 400) or (category <> 'species' and leaves_per_day is null))
);
alter table public.user_plants
  add constraint user_plants_user_species_unique unique(user_id,species_id),
  add column active_seconds_total numeric not null default 0 check(active_seconds_total >= 0),
  add column active_since timestamptz,
  add column reward_track_version integer not null default 1;
do $$ begin
  if exists(select 1 from public.user_plants where not equipped) then
    raise exception 'inactive_legacy_plants_require_age_audit';
  end if;
  update public.user_plants set active_seconds_total = greatest(0,extract(epoch from(now()-planted_at))), active_since=now() where equipped;
end $$;
alter table public.user_plants add constraint user_plants_active_clock_check check(equipped = (active_since is not null));
alter table public.user_plant_settings add column theme_id text not null default 'default';
create table public.plant_collection_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  active_revision bigint not null default 0 check(active_revision>=0)
);
create table public.plant_account_care_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day_key date not null,
  care_plant_id uuid not null references public.user_plants(id),
  goal_ml integer not null check(goal_ml between 250 and 10000),
  water_ml integer not null default 0 check(water_ml>=0),
  care_completed boolean not null default false,
  growth_increment_awarded boolean not null default false,
  bonus_resolved boolean not null default false,
  primary key(user_id,day_key)
);
create index plant_account_care_plant_idx on public.plant_account_care_days(care_plant_id,day_key);
insert into public.plant_account_care_days(user_id,day_key,care_plant_id,goal_ml,water_ml,care_completed,growth_increment_awarded,bonus_resolved)
select p.user_id,d.day_key,p.id,s.daily_water_goal_ml,d.water_ml,d.growth_awarded,
  exists(select 1 from public.plant_water_logs l where l.user_plant_id=p.id and l.day_key=d.day_key and l.growth_advanced),true
from public.plant_daily_progress d join public.user_plants p on p.id=d.user_plant_id
join public.user_plant_settings s on s.user_id=p.user_id where d.water_ml>0;
create table public.plant_species_reward_tracks (
  species_id uuid not null references public.plant_species(id),
  track_version integer not null,
  reward_day integer not null references public.plant_growth_rewards(reward_day),
  leaves integer not null check(leaves>=0),
  golden_leaves integer not null check(golden_leaves>=0),
  primary key(species_id,track_version,reward_day)
);
create table public.plant_collection_operations (
  user_id uuid not null references public.profiles(id) on delete cascade,
  idempotency_key uuid not null,
  input jsonb not null,
  receipt jsonb not null,
  created_at timestamptz not null default now(),
  primary key(user_id,idempotency_key)
);
alter table public.plant_gifts
  add column payload_version integer not null default 1,
  add column ground_slot smallint check(ground_slot between 0 and 5),
  add column ground_layout_version integer not null default 1;
create unique index plant_gifts_pending_slot_idx on public.plant_gifts(user_plant_id,ground_slot) where status='pending' and ground_slot is not null;
create table public.plant_collection_reservations (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null references public.plant_collection_catalog(item_id),
  gift_id uuid not null references public.plant_gifts(id) on delete cascade,
  primary key(user_id,item_id),
  unique(gift_id)
);
create index plant_collection_reservation_gift_idx on public.plant_collection_reservations(gift_id);

create function public.ensure_myplant_initialized_atomic(p_user_id uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v_species uuid; v_pot uuid; v_plant uuid;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,7319));
  -- Existing level-5 entitlement: append only this key under the profile lock.
  update public.profiles set cosmeticos=jsonb_set(
    jsonb_set(coalesce(cosmeticos,'{}'::jsonb),'{desbloqueados}',coalesce(cosmeticos->'desbloqueados','[]'::jsonb)||jsonb_build_array('myplant_leaves_autumn'),true),
    '{desbloqueios_pendentes}',coalesce(cosmeticos->'desbloqueios_pendentes','[]'::jsonb)||jsonb_build_array('myplant_leaves_autumn'),true)
    where id=p_user_id and coalesce((gamificacao->>'nivel_xp')::integer,0)>=700
      and not(coalesce(cosmeticos->'desbloqueados','[]'::jsonb) ? 'myplant_leaves_autumn');
  select id into v_species from public.plant_species where slug='sprout_01';
  select id into v_pot from public.plant_pots where slug='default';
  if v_species is null or v_pot is null then raise exception 'myplant_catalog_missing'; end if;
  insert into public.user_plant_settings(user_id) values(p_user_id) on conflict do nothing;
  insert into public.plant_collection_state(user_id) values(p_user_id) on conflict do nothing;
  insert into public.user_plants(user_id,species_id) values(p_user_id,v_species) on conflict(user_id,species_id) do nothing;
  select id into v_plant from public.user_plants where user_id=p_user_id and equipped;
  if v_plant is null then
    update public.user_plants set equipped=true,active_since=now() where user_id=p_user_id and species_id=v_species returning id into v_plant;
  end if;
  if not exists(select 1 from public.user_plant_pots where user_id=p_user_id and equipped) then
    insert into public.user_plant_pots(user_id,pot_id,equipped) values(p_user_id,v_pot,true)
    on conflict(user_id,pot_id) do update set equipped=true;
  end if;
  insert into public.plant_passive_wallet(user_plant_id) values(v_plant) on conflict do nothing;
  return v_plant;
end $$;

create function public.myplant_assert_active(p_user_id uuid,p_plant_id uuid,p_revision bigint) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v_active uuid; v_revision bigint;
begin
  v_active:=public.ensure_myplant_initialized_atomic(p_user_id);
  select active_revision into v_revision from public.plant_collection_state where user_id=p_user_id;
  if p_plant_id is null and p_revision is null then
    if v_revision<>0 then raise exception 'client_update_required'; end if;
  elsif p_plant_id is null or p_revision is null or p_plant_id<>v_active or p_revision<>v_revision then
    raise exception 'plant_selection_changed';
  end if;
  return v_active;
end $$;

create function public.garden_owns_item(p_user_id uuid,p_item_id text) returns boolean
language sql security invoker set search_path='' as $$
  select exists(select 1 from public.user_plants p join public.plant_species s on s.id=p.species_id where p.user_id=p_user_id and s.slug=p_item_id)
    or exists(select 1 from public.profiles p where p.id=p_user_id and coalesce(p.cosmeticos->'desbloqueados','[]'::jsonb) ? p_item_id);
$$;

create function public.garden_roll_bonus(p_user_id uuid,p_source text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_chance integer; v_item public.plant_collection_catalog%rowtype; v_eligible text[]; v_rarity text; v_category text; v_total numeric; v_roll numeric; v_full boolean:=false;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  if not (select enabled from public.plant_collection_config where id) then return '[]'::jsonb; end if;
  if p_source not in ('daily','nutrition','level','mega','growth','care','day30') then raise exception 'invalid_garden_bonus_source'; end if;
  if p_source<>'day30' then
    select (bonus_chances->>p_source)::integer into v_chance from public.plant_collection_config where id;
    if floor(random()*10000)>=v_chance then return '[]'::jsonb; end if;
  end if;
  perform public.ensure_myplant_initialized_atomic(p_user_id);
  select array_agg(c.item_id) into v_eligible from public.plant_collection_catalog c
    where c.enabled and c.price>0 and (p_source<>'day30' or c.category='species')
      and not public.garden_owns_item(p_user_id,c.item_id)
      and not exists(select 1 from public.plant_collection_reservations r where r.user_id=p_user_id and r.item_id=c.item_id);
  if v_eligible is null then
    if p_source='day30' then return jsonb_build_array(jsonb_build_object('type','leaves','amount',1000,'label','Coleção de árvores','compensated',true,'reason','no_unowned_unreserved_species')); end if;
    v_full:=true;
    select array_agg(item_id) into v_eligible from public.plant_collection_catalog where enabled and price>0;
  end if;
  select sum(weight) into v_total from (values('comum',5500),('raro',2700),('epico',1200),('lendario',450),('mitico',140),('secreto',10)) w(rarity,weight)
    where exists(select 1 from public.plant_collection_catalog c where c.item_id=any(v_eligible) and c.rarity=w.rarity);
  v_roll:=random()*v_total;
  select rarity into v_rarity from (
    select w.rarity,sum(weight) over(order by weight desc,rarity) cumulative
    from (values('comum',5500),('raro',2700),('epico',1200),('lendario',450),('mitico',140),('secreto',10)) w(rarity,weight)
    where exists(select 1 from public.plant_collection_catalog c where c.item_id=any(v_eligible) and c.rarity=w.rarity)
  ) weights where cumulative>v_roll order by cumulative limit 1;
  select sum(weight) into v_total from (values('species',2500),('tree',1500),('ground',2500),('leaves',2000),('theme',1500)) w(category,weight)
    where exists(select 1 from public.plant_collection_catalog c where c.item_id=any(v_eligible) and c.rarity=v_rarity and c.category=w.category);
  v_roll:=random()*v_total;
  select category into v_category from (
    select w.category,sum(weight) over(order by weight desc,category) cumulative
    from (values('species',2500),('tree',1500),('ground',2500),('leaves',2000),('theme',1500)) w(category,weight)
    where exists(select 1 from public.plant_collection_catalog c where c.item_id=any(v_eligible) and c.rarity=v_rarity and c.category=w.category)
  ) weights where cumulative>v_roll order by cumulative limit 1;
  select * into v_item from public.plant_collection_catalog where item_id=any(v_eligible) and rarity=v_rarity and category=v_category order by random() limit 1;
  if v_full then return jsonb_build_array(jsonb_build_object('type','leaves','amount',floor(v_item.price*0.25),'label',v_item.name,'rarity',v_item.rarity,'compensated',true,'reason','collection_complete')); end if;
  return jsonb_build_array(jsonb_build_object('type',case when v_item.category='species' then 'plant_species' else 'plant_cosmetic' end,
    'item_id',v_item.item_id,'label',v_item.name,'rarity',v_item.rarity,'amount',1,'price_snapshot',v_item.price,'compensation',floor(v_item.price*0.25),'odds_version',2));
end $$;

create function public.garden_grant_bonus(p_user_id uuid,p_rewards jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_item jsonb; v_result jsonb:='[]'::jsonb; v_id uuid; v_kind text; v_amount integer; v_catalog public.plant_collection_catalog%rowtype;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  for v_item in select value from jsonb_array_elements(coalesce(p_rewards,'[]'::jsonb)) loop
    v_kind:=v_item->>'type';
    if v_kind='leaves' then
      v_amount:=(v_item->>'amount')::integer;
      if v_amount<1 or v_amount>100000 then raise exception 'invalid_garden_compensation'; end if;
      perform public.evolyn_apply_economy_delta(p_user_id,(now() at time zone 'America/Sao_Paulo')::date,0,0,0,v_amount,0,0,null);
      v_result:=v_result||jsonb_build_array(v_item);
    elsif v_kind in ('plant_species','plant_cosmetic') then
      select * into v_catalog from public.plant_collection_catalog where item_id=v_item->>'item_id';
      if not found or (v_kind='plant_species')<>(v_catalog.category='species') then raise exception 'invalid_garden_reward'; end if;
      if public.garden_owns_item(p_user_id,v_catalog.item_id) then
        v_amount:=(v_item->>'compensation')::integer;
        if v_amount<1 or v_amount>100000 then raise exception 'invalid_garden_compensation'; end if;
        perform public.evolyn_apply_economy_delta(p_user_id,(now() at time zone 'America/Sao_Paulo')::date,0,0,0,v_amount,0,0,null);
        v_result:=v_result||jsonb_build_array(jsonb_build_object('type','leaves','amount',v_amount,'label',v_catalog.name,'compensated',true,'reason','acquired_before_opening'));
      elsif v_kind='plant_species' then
        perform public.ensure_myplant_initialized_atomic(p_user_id);
        insert into public.user_plants(user_id,species_id,display_name,reward_track_version)
          select p_user_id,id,name,2 from public.plant_species where slug=v_catalog.item_id returning id into v_id;
        insert into public.plant_passive_wallet(user_plant_id) values(v_id);
        v_result:=v_result||jsonb_build_array(v_item||jsonb_build_object('plant_id',v_id));
      else
        perform public.evolyn_apply_economy_delta(p_user_id,(now() at time zone 'America/Sao_Paulo')::date,0,0,0,0,0,0,v_catalog.item_id);
        v_result:=v_result||jsonb_build_array(v_item);
      end if;
    else raise exception 'invalid_garden_reward'; end if;
  end loop;
  return v_result;
end $$;

create function public.garden_assign_gift_slot() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.profiles where id=new.user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text,7319));
  select slot into new.ground_slot from generate_series(0,5) slot
    where not exists(select 1 from public.plant_gifts where user_plant_id=new.user_plant_id and status='pending' and ground_slot=slot)
    order by random() limit 1;
  return new;
end $$;
create trigger plant_gift_ground_slot before insert on public.plant_gifts for each row execute function public.garden_assign_gift_slot();

create function public.garden_prepare_gift_bonus() returns trigger
language plpgsql security invoker set search_path='' as $$
declare v_bonus jsonb;
begin
  if new.payload_version=1 and new.source_kind='growth' and new.growth_reward_day in (10,20,30) then
    v_bonus:=public.garden_roll_bonus(new.user_id,case when new.growth_reward_day=30 then 'day30' else 'growth' end);
    if jsonb_array_length(v_bonus)>0 then
      update public.plant_gifts set payload_version=2,reward_payload=reward_payload||jsonb_build_object('bonus_rewards',v_bonus) where id=new.id;
    end if;
  else v_bonus:=coalesce(new.reward_payload->'bonus_rewards','[]'::jsonb); end if;
  insert into public.plant_collection_reservations(user_id,item_id,gift_id)
    select new.user_id,r->>'item_id',new.id from jsonb_array_elements(coalesce(v_bonus,'[]'::jsonb)) r where r->>'type' in ('plant_species','plant_cosmetic');
  return new;
end $$;
create trigger plant_gift_collection_bonus after insert on public.plant_gifts for each row execute function public.garden_prepare_gift_bonus();

-- Assign positions only: old reward payloads remain byte-for-byte unchanged.
with positions as(select id,row_number() over(partition by user_plant_id order by created_at,id)-1 slot from public.plant_gifts where status='pending')
update public.plant_gifts g set ground_slot=p.slot from positions p where p.id=g.id and p.slot<6;

do $$ declare t text; begin
  foreach t in array array['plant_collection_config','plant_collection_catalog','plant_collection_state','plant_account_care_days','plant_species_reward_tracks','plant_collection_operations','plant_collection_reservations'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public,anon,authenticated',t);
    execute format('grant all on table public.%I to service_role',t);
  end loop;
end $$;

CREATE OR REPLACE FUNCTION public.myplant_home_atomic(p_user_id uuid, p_day_key date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_care public.plant_account_care_days%rowtype;
  v_revision bigint;
  v_species public.plant_species%rowtype;
  v_pot public.plant_pots%rowtype;
  v_plant public.user_plants%rowtype;
  v_settings public.user_plant_settings%rowtype;
  v_daily public.plant_daily_progress%rowtype;
  v_wallet public.plant_passive_wallet%rowtype;
  v_boost public.plant_boost_state%rowtype;
  v_elapsed numeric := 0;
  v_boost_elapsed numeric := 0;
  v_normal_equivalent numeric := 0;
  v_boost_equivalent numeric := 0;
  v_fractional_total numeric := 0;
  v_pending_total integer := 0;
  v_pending_common integer := 0;
  v_pending_golden integer := 0;
  v_new_units integer := 0;
  v_pending_json jsonb := '[]'::jsonb;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;
  perform public.ensure_myplant_initialized_atomic(p_user_id);
  select * into v_settings from public.user_plant_settings where user_id=p_user_id;
  select * into v_plant from public.user_plants where user_id=p_user_id and equipped for update;
  select * into v_species from public.plant_species where id=v_plant.species_id;
  select p.* into v_pot from public.user_plant_pots up join public.plant_pots p on p.id = up.pot_id
    where up.user_id = p_user_id and up.equipped;
  insert into public.plant_daily_progress (user_plant_id, day_key) values (v_plant.id, p_day_key) on conflict do nothing;
  select * into v_daily from public.plant_daily_progress where user_plant_id = v_plant.id and day_key = p_day_key;
  insert into public.plant_passive_wallet (user_plant_id) values (v_plant.id) on conflict do nothing;
  select * into v_wallet from public.plant_passive_wallet where user_plant_id = v_plant.id for update;
  insert into public.plant_boost_state (user_id, user_plant_id, day_key, butterfly_next_check_at)
    values (p_user_id, v_plant.id, p_day_key, now() + interval '15 hours') on conflict (user_id) do nothing;
  select * into v_boost from public.plant_boost_state where user_id = p_user_id for update;
  if v_boost.day_key <> p_day_key then
    update public.plant_boost_state set day_key = p_day_key, free_used = false, rewarded_ads_used = 0, updated_at = now()
      where user_id = p_user_id returning * into v_boost;
  end if;

  if not v_boost.butterfly_available and v_boost.butterfly_next_check_at <= now() then
    if pg_catalog.random() < 0.10 then
      update public.plant_boost_state set butterfly_available = true, updated_at = now()
        where user_id = p_user_id returning * into v_boost;
    else
      update public.plant_boost_state set butterfly_next_check_at = now() + interval '15 hours', updated_at = now()
        where user_id = p_user_id returning * into v_boost;
    end if;
  end if;

  select count(*)::integer into v_pending_total
  from public.plant_pending_leaves where user_plant_id = v_plant.id;
  v_elapsed := greatest(0, extract(epoch from (now() - v_wallet.last_generation_at)));
  v_boost_elapsed := case when v_boost.boost_until is not null and v_boost.boost_until > v_wallet.last_generation_at
    then greatest(0, extract(epoch from (least(now(), v_boost.boost_until) - v_wallet.last_generation_at))) else 0 end;
  v_normal_equivalent := (v_elapsed / 86400) * v_species.passive_leaves_per_day;
  -- Each boost retains its server-confirmed multiplier for its complete window.
  v_boost_equivalent := (v_boost_elapsed / 86400) * v_species.passive_leaves_per_day * (v_boost.boost_multiplier - 1);
  v_fractional_total := greatest(0, v_wallet.accrued_leaves + v_normal_equivalent + v_boost_equivalent);
  v_new_units := least(
    greatest(0, v_species.passive_cap_leaves - v_pending_total),
    floor(v_fractional_total)::integer
  );

  if v_new_units > 0 then
    insert into public.plant_pending_leaves (user_id, user_plant_id, tone)
    select p_user_id, v_plant.id,
      case when pg_catalog.random() < 0.01 then 'golden' else 'common' end
    from generate_series(1, v_new_units);
    v_pending_total := v_pending_total + v_new_units;
  end if;

  update public.plant_passive_wallet set
    accrued_leaves = case
      when v_pending_total >= v_species.passive_cap_leaves then 0
      else v_fractional_total - floor(v_fractional_total)
    end,
    accrued_golden_leaves = 0,
    last_generation_at = now(),
    updated_at = now()
  where user_plant_id = v_plant.id returning * into v_wallet;

  select count(*) filter (where tone = 'common')::integer,
         count(*) filter (where tone = 'golden')::integer,
         coalesce(jsonb_agg(jsonb_build_object('id', id, 'tone', tone, 'created_at', created_at)
           order by created_at, id), '[]'::jsonb)
  into v_pending_common, v_pending_golden, v_pending_json
  from public.plant_pending_leaves where user_plant_id = v_plant.id;
  v_pending_total := v_pending_common + v_pending_golden;

  select * into v_care from public.plant_account_care_days where user_id=p_user_id and day_key=p_day_key;
  select active_revision into v_revision from public.plant_collection_state where user_id=p_user_id;
  return jsonb_build_object(
    'active_revision',v_revision,'server_now',now(),
    'active_seconds',v_plant.active_seconds_total+greatest(0,extract(epoch from(now()-v_plant.active_since))),
    'can_switch',v_care.care_plant_id is null or coalesce(v_care.care_completed,false),
    'collection_enabled',(select enabled from public.plant_collection_config where id),
    'plant_id', v_plant.id, 'species', v_species.slug, 'pot', v_pot.slug, 'growth_day', v_plant.growth_day,
    'total_water_ml', v_plant.total_water_ml, 'planted_at', v_plant.planted_at,
    'today', jsonb_build_object('day_key', p_day_key, 'water_ml',coalesce(v_care.water_ml,0),'goal_ml',coalesce(v_care.goal_ml,v_settings.daily_water_goal_ml),
      'percent',least(1,coalesce(v_care.water_ml,0)::numeric/coalesce(v_care.goal_ml,v_settings.daily_water_goal_ml)),
      'growth_awarded',coalesce(v_care.care_completed,false),'care_completed',coalesce(v_care.care_completed,false),
      'care_plant_id',v_care.care_plant_id,'care_plant_name',(select display_name from public.user_plants where id=v_care.care_plant_id)),
    'passive', jsonb_build_object('accrued_leaves', v_pending_common,
      'accrued_golden_leaves', v_pending_golden, 'accrued_total', v_pending_total,
      'pending_leaves', v_pending_json,
      'cap', v_species.passive_cap_leaves, 'claimable', v_pending_total > 0, 'last_generation_at', v_wallet.last_generation_at),
    'boost', jsonb_build_object('active', coalesce(v_boost.boost_until > now(), false), 'boost_until', v_boost.boost_until,
      'multiplier', case when v_boost.boost_until > now() then v_boost.boost_multiplier else 1 end, 'free_used_today', v_boost.free_used,
      'rewarded_ads_used', v_boost.rewarded_ads_used, 'rewarded_ads_remaining', 3 - v_boost.rewarded_ads_used,
      'rewarded_ads_available', false, 'butterfly_available', v_boost.butterfly_available,
      'butterfly_next_check_at', v_boost.butterfly_next_check_at, 'golden_bonus_pp', 0)
  );
end;
$function$
;
create function public.water_myplant_v2_atomic(p_user_id uuid,p_day_key date,p_amount_ml integer,p_idempotency_key uuid,p_plant_id uuid,p_revision bigint)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_active uuid; v_plant public.user_plants%rowtype; v_care public.plant_account_care_days%rowtype;
  v_settings public.user_plant_settings%rowtype; v_old public.plant_water_logs%rowtype; v_op public.plant_collection_operations%rowtype;
  v_input jsonb:=jsonb_build_object('action','water','plant_id',p_plant_id,'revision',p_revision,'amount_ml',p_amount_ml);
  v_result jsonb; v_growth boolean:=false; v_transition boolean:=false; v_bonus jsonb:='[]'::jsonb;
  v_core integer:=0; v_config public.plant_gift_config%rowtype; v_gift uuid;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,7319));
  select * into v_op from public.plant_collection_operations where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_op.input<>v_input then raise exception 'idempotency_payload_changed'; end if;
    return v_op.receipt||jsonb_build_object('status','already_applied');
  end if;
  select * into v_old from public.plant_water_logs where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_old.amount_ml<>p_amount_ml or (p_plant_id is not null and p_plant_id<>v_old.user_plant_id) then raise exception 'idempotency_payload_changed'; end if;
    return jsonb_build_object('status','already_applied','amount_ml',v_old.amount_ml,'growth_advanced',v_old.growth_advanced,
      'care_plant_id',v_old.user_plant_id,'gift_created',exists(select 1 from public.plant_gifts where user_id=p_user_id and create_idempotency_key=p_idempotency_key));
  end if;
  if p_day_key<>(now() at time zone 'America/Sao_Paulo')::date then raise exception 'invalid_care_day'; end if;
  v_active:=public.myplant_assert_active(p_user_id,p_plant_id,p_revision);
  select * into v_settings from public.user_plant_settings where user_id=p_user_id;
  if p_amount_ml not in (150,200,250,300,350,500) or p_amount_ml<>v_settings.cup_size_ml then raise exception 'water_amount_must_match_configured_cup'; end if;
  insert into public.plant_account_care_days(user_id,day_key,care_plant_id,goal_ml)
    values(p_user_id,p_day_key,v_active,v_settings.daily_water_goal_ml) on conflict do nothing;
  select * into v_care from public.plant_account_care_days where user_id=p_user_id and day_key=p_day_key for update;
  if v_care.water_ml>=v_care.goal_ml then raise exception 'daily_water_complete'; end if;
  perform public.myplant_home_atomic(p_user_id,p_day_key);
  select * into v_plant from public.user_plants where id=v_care.care_plant_id and user_id=p_user_id for update;
  v_care.water_ml:=v_care.water_ml+p_amount_ml;
  if not v_care.care_completed and v_care.water_ml>=ceil(v_care.goal_ml*0.8) then
    v_transition:=true; v_care.care_completed:=true;
    if v_plant.growth_day<30 then v_growth:=true; end if;
    v_care.growth_increment_awarded:=v_growth;
    v_bonus:=public.garden_roll_bonus(p_user_id,'care');
    v_care.bonus_resolved:=true;
  end if;
  update public.plant_account_care_days set water_ml=v_care.water_ml,care_completed=v_care.care_completed,
    growth_increment_awarded=v_care.growth_increment_awarded,bonus_resolved=v_care.bonus_resolved where user_id=p_user_id and day_key=p_day_key;
  insert into public.plant_daily_progress(user_plant_id,day_key,water_ml,growth_awarded,growth_awarded_at)
    values(v_plant.id,p_day_key,v_care.water_ml,v_care.care_completed,case when v_care.care_completed then now() end)
    on conflict(user_plant_id,day_key) do update set water_ml=excluded.water_ml,growth_awarded=excluded.growth_awarded,
      growth_awarded_at=coalesce(public.plant_daily_progress.growth_awarded_at,excluded.growth_awarded_at),updated_at=now();
  update public.user_plants set growth_day=growth_day+case when v_growth then 1 else 0 end,total_water_ml=total_water_ml+p_amount_ml,
    last_watered_at=now(),updated_at=now() where id=v_plant.id;
  insert into public.plant_water_logs(user_id,user_plant_id,day_key,amount_ml,idempotency_key,growth_advanced)
    values(p_user_id,v_plant.id,p_day_key,p_amount_ml,p_idempotency_key,v_growth);
  select * into v_config from public.plant_gift_config where source_kind='watering';
  if floor(random()*10000)<v_config.chance_basis_points then
    v_core:=v_config.min_leaves+floor(random()*(v_config.max_leaves-v_config.min_leaves+1))::integer;
  end if;
  if v_core>0 or jsonb_array_length(v_bonus)>0 then
    insert into public.plant_gifts(user_id,user_plant_id,source_kind,gift_kind,source_key,reward_payload,payload_version,create_idempotency_key)
      values(p_user_id,v_plant.id,'watering','watering',p_idempotency_key::text,
        jsonb_build_object('leaves',v_core,'golden_leaves',0,'bonus_rewards',v_bonus),2,p_idempotency_key) returning id into v_gift;
  end if;
  perform public.record_valid_daily_action_with_status(p_user_id,'myplant_watered',now());
  v_result:=jsonb_build_object('status','watered','amount_ml',p_amount_ml,'growth_advanced',v_growth,'care_completed',v_care.care_completed,
    'care_plant_id',v_plant.id,'gift_created',v_gift is not null);
  insert into public.plant_collection_operations(user_id,idempotency_key,input,receipt) values(p_user_id,p_idempotency_key,v_input,v_result);
  return v_result;
end $$;

create or replace function public.water_myplant_atomic(p_user_id uuid,p_day_key date,p_amount_ml integer,p_idempotency_key uuid)
returns jsonb language sql security invoker set search_path='' as $$
  select public.water_myplant_v2_atomic(p_user_id,p_day_key,p_amount_ml,p_idempotency_key,null,null);
$$;

create function public.activate_myplant_species_atomic(p_user_id uuid,p_plant_id uuid,p_revision bigint,p_idempotency_key uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_active uuid; v_old public.user_plants%rowtype; v_target public.user_plants%rowtype;
  v_care public.plant_account_care_days%rowtype; v_op public.plant_collection_operations%rowtype; v_new_revision bigint;
  v_input jsonb:=jsonb_build_object('action','activate','plant_id',p_plant_id,'revision',p_revision); v_result jsonb;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,7319));
  select * into v_op from public.plant_collection_operations where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_op.input<>v_input then raise exception 'idempotency_payload_changed'; end if;
    return v_op.receipt||jsonb_build_object('status','already_applied');
  end if;
  if not(select enabled from public.plant_collection_config where id) then raise exception 'garden_collection_unavailable'; end if;
  v_active:=public.ensure_myplant_initialized_atomic(p_user_id);
  if p_revision is null or p_revision<>(select active_revision from public.plant_collection_state where user_id=p_user_id) then raise exception 'plant_selection_changed'; end if;
  select * into v_target from public.user_plants where user_id=p_user_id and id=p_plant_id for update;
  if not found then raise exception 'plant_not_owned'; end if;
  select * into v_care from public.plant_account_care_days where user_id=p_user_id and day_key=(now() at time zone 'America/Sao_Paulo')::date;
  if v_active<>p_plant_id and v_care.care_plant_id is not null and not v_care.care_completed then raise exception 'daily_care_incomplete'; end if;
  if v_active<>p_plant_id then
    perform public.myplant_home_atomic(p_user_id,(now() at time zone 'America/Sao_Paulo')::date);
    update public.user_plants set equipped=false,active_seconds_total=active_seconds_total+greatest(0,extract(epoch from(now()-active_since))),active_since=null,updated_at=now() where id=v_active;
    update public.user_plants set equipped=true,active_since=now(),updated_at=now() where id=p_plant_id;
    insert into public.plant_passive_wallet(user_plant_id) values(p_plant_id) on conflict(user_plant_id) do update set last_generation_at=now();
    update public.plant_boost_state set user_plant_id=p_plant_id where user_id=p_user_id;
    update public.plant_collection_state set active_revision=active_revision+1 where user_id=p_user_id;
  end if;
  select active_revision into v_new_revision from public.plant_collection_state where user_id=p_user_id;
  v_result:=jsonb_build_object('status','activated','plant_id',p_plant_id,'active_revision',v_new_revision);
  insert into public.plant_collection_operations(user_id,idempotency_key,input,receipt) values(p_user_id,p_idempotency_key,v_input,v_result);
  return v_result;
end $$;

create function public.purchase_garden_item_atomic(p_user_id uuid,p_item_id text,p_idempotency_key uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_item public.plant_collection_catalog%rowtype; v_cos jsonb; v_balance bigint; v_op public.plant_collection_operations%rowtype;
  v_input jsonb:=jsonb_build_object('action','purchase','item_id',p_item_id); v_result jsonb; v_rewards jsonb;
begin
  select cosmeticos into v_cos from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  select * into v_op from public.plant_collection_operations where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_op.input<>v_input then raise exception 'idempotency_payload_changed'; end if;
    return v_op.receipt||jsonb_build_object('status','already_applied');
  end if;
  if not(select enabled from public.plant_collection_config where id) then raise exception 'garden_collection_unavailable'; end if;
  select * into v_item from public.plant_collection_catalog where item_id=p_item_id and enabled and price>0;
  if not found then raise exception 'garden_item_unavailable'; end if;
  if public.garden_owns_item(p_user_id,p_item_id) then raise exception 'garden_item_already_owned'; end if;
  v_balance:=coalesce((v_cos->>'moedas')::bigint,0);
  if v_balance<v_item.price then raise exception 'insufficient_balance'; end if;
  update public.profiles set cosmeticos=jsonb_set(coalesce(cosmeticos,'{}'::jsonb),'{moedas}',to_jsonb(v_balance-v_item.price),true),updated_at=now() where id=p_user_id;
  v_rewards:=public.garden_grant_bonus(p_user_id,jsonb_build_array(jsonb_build_object('type',case when v_item.category='species' then 'plant_species' else 'plant_cosmetic' end,
    'item_id',v_item.item_id,'label',v_item.name,'rarity',v_item.rarity,'amount',1,'compensation',floor(v_item.price*0.25))));
  v_result:=jsonb_build_object('status','purchased','item_id',v_item.item_id,'price',v_item.price,'rewards',v_rewards,'balance_after',v_balance-v_item.price);
  insert into public.plant_collection_operations(user_id,idempotency_key,input,receipt) values(p_user_id,p_idempotency_key,v_input,v_result);
  return v_result;
end $$;

create function public.claim_myplant_growth_v2_atomic(p_user_id uuid,p_day_key date,p_reward_day integer,p_idempotency_key uuid,p_plant_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_plant public.user_plants%rowtype; v_claim public.plant_growth_reward_claims%rowtype; v_reward public.plant_species_reward_tracks%rowtype;
  v_gift public.plant_gifts%rowtype; v_result jsonb; v_grant jsonb; v_id uuid;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,7319));
  select * into v_claim from public.plant_growth_reward_claims where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_claim.reward_day<>p_reward_day or (p_plant_id is not null and v_claim.user_plant_id<>p_plant_id) then raise exception 'idempotency_payload_changed'; end if;
    if v_claim.reward_snapshot->>'status'='gift_pending' then
      select * into v_gift from public.plant_gifts where user_plant_id=v_claim.user_plant_id and growth_reward_day=p_reward_day;
      return v_gift.create_receipt||jsonb_build_object('status','already_created');
    end if;
    return v_claim.reward_snapshot||jsonb_build_object('status','already_claimed');
  end if;
  v_id:=case when p_plant_id is null then public.myplant_assert_active(p_user_id,null,null) else p_plant_id end;
  select * into v_plant from public.user_plants where id=v_id and user_id=p_user_id for update;
  if not found then raise exception 'plant_not_owned'; end if;
  select * into v_claim from public.plant_growth_reward_claims where user_plant_id=v_id and reward_day=p_reward_day;
  if found then
    if v_claim.reward_snapshot->>'status'='gift_pending' then
      select * into v_gift from public.plant_gifts where user_plant_id=v_id and growth_reward_day=p_reward_day;
      return v_gift.create_receipt||jsonb_build_object('status','already_created');
    end if;
    return v_claim.reward_snapshot||jsonb_build_object('status','already_claimed');
  end if;
  if p_reward_day>v_plant.growth_day then raise exception 'myplant_reward_locked'; end if;
  select * into v_reward from public.plant_species_reward_tracks where species_id=v_plant.species_id and track_version=v_plant.reward_track_version and reward_day=p_reward_day;
  if not found then raise exception 'myplant_reward_missing'; end if;
  if p_reward_day in (10,20,30) then
    insert into public.plant_gifts(user_id,user_plant_id,source_kind,gift_kind,source_key,growth_reward_day,reward_payload,create_idempotency_key)
      values(p_user_id,v_id,'growth',case when p_reward_day=30 then 'mega' else 'evolution' end,p_reward_day::text,p_reward_day,
        jsonb_build_object('leaves',v_reward.leaves,'golden_leaves',v_reward.golden_leaves),p_idempotency_key) returning * into v_gift;
    v_result:=jsonb_build_object('status','created','gift',jsonb_build_object('id',v_gift.id,'kind',v_gift.gift_kind,'source','growth','reward_day',p_reward_day,
      'created_at',v_gift.created_at,'ground_slot',v_gift.ground_slot,'ground_layout_version',1));
    update public.plant_gifts set create_receipt=v_result where id=v_gift.id;
  else
    v_grant:=public.evolyn_apply_economy_delta(p_user_id,p_day_key,0,0,0,v_reward.leaves,v_reward.golden_leaves,0,null);
    v_result:=jsonb_build_object('status','claimed','reward',jsonb_build_object('leaves',v_reward.leaves,'golden_leaves',v_reward.golden_leaves),'grant',v_grant);
  end if;
  insert into public.plant_growth_reward_claims(user_id,user_plant_id,reward_day,idempotency_key,reward_snapshot)
    values(p_user_id,v_id,p_reward_day,p_idempotency_key,case when v_gift.id is not null then
      jsonb_build_object('status','gift_pending','gift_id',v_gift.id,'reward',jsonb_build_object('day',p_reward_day,'leaves',v_reward.leaves,'golden_leaves',v_reward.golden_leaves)) else v_result end);
  return v_result;
end $$;

-- Versioned manifest seed; parity asserted by integration tests.
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('sprout_01','species','Broto Evolyn','O começo de toda jornada.','comum',0,'["#286e4d","#3d9561","#69b979","#a2d98d"]'::jsonb,100);
insert into public.plant_species(slug,name,asset_key,passive_leaves_per_day) values('sprout_01','Broto Evolyn','sprout_01',100) on conflict(slug) do nothing;
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('oak_01','species','Carvalho','Uma copa robusta que cresce com sua constância.','raro',1800,'["#195539","#287847","#4c9c57","#88c778"]'::jsonb,140);
insert into public.plant_species(slug,name,asset_key,passive_leaves_per_day) values('oak_01','Carvalho','oak_01',140) on conflict(slug) do nothing;
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('cherry_01','species','Cerejeira','Flores delicadas e uma copa em camadas.','epico',4500,'["#a83e71","#d45f95","#ed96bd","#ffd0de"]'::jsonb,200);
insert into public.plant_species(slug,name,asset_key,passive_leaves_per_day) values('cherry_01','Cerejeira','cherry_01',200) on conflict(slug) do nothing;
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('glacial_pine_01','species','Pinheiro Glacial','Agulhas azuladas e camadas que apontam para o céu.','lendario',10000,'["#236472","#388e98","#73bec6","#c0e8ea"]'::jsonb,260);
insert into public.plant_species(slug,name,asset_key,passive_leaves_per_day) values('glacial_pine_01','Pinheiro Glacial','glacial_pine_01',260) on conflict(slug) do nothing;
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('jacaranda_01','species','Jacarandá','Um jardim de flores violetas sobre galhos abertos.','mitico',22000,'["#4d358a","#7750b4","#ab83db","#d9c3f2"]'::jsonb,330);
insert into public.plant_species(slug,name,asset_key,passive_leaves_per_day) values('jacaranda_01','Jacarandá','jacaranda_01',330) on conflict(slug) do nothing;
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('aurora_01','species','Árvore Aurora','Uma copa rara com tons de aurora.','secreto',45000,'["#246c7a","#44aea2","#95d69e","#e6ccf6"]'::jsonb,400);
insert into public.plant_species(slug,name,asset_key,passive_leaves_per_day) values('aurora_01','Árvore Aurora','aurora_01',400) on conflict(slug) do nothing;
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('midnight_01','species','Árvore Meia-noite','Galhos sinuosos e magia de Halloween, o ano inteiro.','epico',4500,'["#55356c","#85529a","#c078b7","#f3b672"]'::jsonb,200);
insert into public.plant_species(slug,name,asset_key,passive_leaves_per_day) values('midnight_01','Árvore Meia-noite','midnight_01',200) on conflict(slug) do nothing;
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_tree_silver','tree','Casca Prateada','Casca Prateada: personalize seu jardim sem alterar sua produção.','raro',600,'["#536470","#8199a4","#c8d9de"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_tree_ruby','tree','Rubi','Rubi: personalize seu jardim sem alterar sua produção.','epico',1200,'["#692e42","#a24758","#db7b7d"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_tree_obsidian','tree','Obsidiana','Obsidiana: personalize seu jardim sem alterar sua produção.','lendario',2400,'["#343047","#574664","#9681ab"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_leaves_red','leaves','Rubra','Rubra: personalize seu jardim sem alterar sua produção.','comum',300,'["#7b2947","#b24360","#db7280","#f3a99a"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_leaves_ocean','leaves','Oceânica','Oceânica: personalize seu jardim sem alterar sua produção.','raro',600,'["#255c8c","#368bbb","#6bbdda","#aae6e8"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_leaves_crystal','leaves','Cristal','Cristal: personalize seu jardim sem alterar sua produção.','epico',1200,'["#56469b","#8a77cb","#c1b5f0","#eee7ff"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_leaves_solar','leaves','Solar','Solar: personalize seu jardim sem alterar sua produção.','lendario',2400,'["#9c6228","#d79335","#f1bd57","#ffdfa0"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_leaves_nebula','leaves','Nebulosa','Nebulosa: personalize seu jardim sem alterar sua produção.','mitico',4800,'["#594178","#99629b","#ce90c0","#f3bada"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_leaves_aurora','leaves','Aurora','Aurora: personalize seu jardim sem alterar sua produção.','secreto',9600,'["#307e8b","#6fb9a6","#bad88e","#eabef5"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_ground_moss','ground','Musgo','Musgo: personalize seu jardim sem alterar sua produção.','comum',300,'["#356946","#568458","#83a970"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_ground_sand','ground','Areia','Areia: personalize seu jardim sem alterar sua produção.','raro',600,'["#c29960","#dbb87a","#ead39c"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_ground_snow','ground','Neve','Neve: personalize seu jardim sem alterar sua produção.','epico',1200,'["#a0c8d5","#c1e0e5","#e8f4ef"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_ground_crystals','ground','Cristais','Cristais: personalize seu jardim sem alterar sua produção.','lendario',2400,'["#756ba2","#a199c4","#ccc4e5"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_ground_eclipse','ground','Eclipse','Eclipse: personalize seu jardim sem alterar sua produção.','mitico',4800,'["#514264","#796284","#ad87a0"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_ground_stars','ground','Constelações','Constelações: personalize seu jardim sem alterar sua produção.','secreto',9600,'["#34536d","#587591","#94abc2"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_theme_summer','theme','Verão','Verão: personalize seu jardim sem alterar sua produção.','comum',300,'["#aedac9","#efdaa2","#ffe5af"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_theme_spring','theme','Primavera','Primavera: personalize seu jardim sem alterar sua produção.','raro',600,'["#b2dac7","#dfb3cf","#f6e4bb"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_theme_winter','theme','Inverno','Inverno: personalize seu jardim sem alterar sua produção.','epico',1200,'["#aac9e2","#d3e5f0","#f2f5ed"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_theme_halloween','theme','Halloween','Halloween: personalize seu jardim sem alterar sua produção.','epico',1200,'["#625181","#df9760","#ffd692"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_theme_moonlight','theme','Luar','Luar: personalize seu jardim sem alterar sua produção.','lendario',2400,'["#7ca6c8","#bdd8dc","#e6ebcd"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_theme_aurora','theme','Aurora','Aurora: personalize seu jardim sem alterar sua produção.','mitico',4800,'["#79bea7","#bcabd8","#d8f1c8"]'::jsonb,null);
insert into public.plant_collection_catalog(item_id,category,name,description,rarity,price,colors,leaves_per_day) values('myplant_theme_stellar','theme','Vazio Estelar','Vazio Estelar: personalize seu jardim sem alterar sua produção.','secreto',9600,'["#586888","#a088b4","#d5c8ea"]'::jsonb,null);
insert into public.plant_species_reward_tracks(species_id,track_version,reward_day,leaves,golden_leaves) select s.id,1,r.reward_day,r.leaves,r.golden_leaves from public.plant_species s cross join public.plant_growth_rewards r where s.slug='sprout_01';
insert into public.plant_species_reward_tracks(species_id,track_version,reward_day,leaves,golden_leaves) select s.id,2,r.reward_day,round(r.leaves*f.factor)::integer,round(r.golden_leaves*f.factor)::integer from public.plant_species s join public.plant_collection_catalog c on c.item_id=s.slug join (values('comum',1::numeric),('raro',1.15),('epico',1.3),('lendario',1.5),('mitico',1.7),('secreto',2)) f(rarity,factor) on f.rarity=c.rarity cross join public.plant_growth_rewards r;
create or replace function public.evolyn_claim_daily_gift_atomic_impl(
  p_user_id uuid,
  p_day_key date,
  p_reward jsonb,
  p_reward_non_xp jsonb,
  p_use_pity boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_claim public.daily_reward_claims%rowtype;
  v_xp_day jsonb;
  v_type text;
  v_amount integer;
  v_grant jsonb;
  v_pick jsonb;
  v_reward jsonb;
begin
  if p_day_key <> (now() at time zone 'America/Sao_Paulo')::date then
    raise exception using errcode = 'P0001', message = 'invalid_daily_gift_day';
  end if;
  select coalesce(xp_diario, '{}'::jsonb) into v_xp_day
  from public.profiles where id = p_user_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile_missing'; end if;
  if coalesce(v_xp_day->>'data_reset', '') <> p_day_key::text
    or greatest(0, least(100, coalesce((v_xp_day->>'activity_pontos_hoje')::integer, 0))) < 100 then
    raise exception using errcode = 'P0001', message = 'daily_gift_locked';
  end if;

  insert into public.daily_reward_claims (user_id, day_key, unlocked_at)
  values (p_user_id, p_day_key, now()) on conflict (user_id, day_key) do nothing;
  select * into v_claim from public.daily_reward_claims
  where user_id = p_user_id and day_key = p_day_key for update;
  if v_claim.claimed_at is not null and v_claim.reward_payload is not null then
    return jsonb_build_object('status', 'already_claimed', 'reward', v_claim.reward_payload, 'claimed_at', v_claim.claimed_at);
  end if;

  -- Reserve before pity/grant so retries cannot award twice.
  update public.daily_reward_claims set claimed_at = now()
  where user_id = p_user_id and day_key = p_day_key and claimed_at is null
  returning * into v_claim;
  if not found then
    select * into v_claim from public.daily_reward_claims
    where user_id = p_user_id and day_key = p_day_key;
    return jsonb_build_object('status', 'already_claimed', 'reward', v_claim.reward_payload, 'claimed_at', v_claim.claimed_at);
  end if;

  if p_use_pity then
    v_pick := public.evolyn_pick_gift_reward_with_pity(p_user_id, p_reward, p_reward_non_xp);
    v_reward := v_pick->'reward';
  else
    v_reward := p_reward;
    v_pick := null;
  end if;

  v_type := v_reward->>'type';
  if v_type = 'xp' then
    v_amount := coalesce((v_reward->>'xp')::integer, 0);
    if v_amount not in (25, 35, 50) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_amount, 0, 0, 0, 0, 0, null);
  elsif v_type = 'leaves' then
    v_amount := coalesce((v_reward->>'leaves')::integer, 0);
    if not (v_amount between 10 and 30 or (coalesce((v_reward->>'fallback')::boolean, false) and v_amount = 1000)) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_amount, 0, 0, null);
  elsif v_type = 'golden' then
    v_amount := coalesce((v_reward->>'golden')::integer, 0);
    if not (v_amount between 1 and 3 or (coalesce((v_reward->>'fallback')::boolean, false) and v_amount = 100)) then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, v_amount, 0, null);
  elsif v_type = 'frozen' then
    if coalesce((v_reward->>'frozen')::integer, 0) <> 1 then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 1, null);
  elsif v_type in ('legendary_border', 'mythic_title', 'secret') then
    if nullif(trim(v_reward->>'cosmetic_id'), '') is null then raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward'; end if;
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 0, v_reward->>'cosmetic_id');
  else
    raise exception using errcode = 'P0001', message = 'invalid_daily_gift_reward';
  end if;

  v_reward:=v_reward||jsonb_build_object('bonus_rewards',public.garden_grant_bonus(p_user_id,public.garden_roll_bonus(p_user_id,'daily')));
  update public.daily_reward_claims set reward_type = v_type, reward_payload = v_reward
  where user_id = p_user_id and day_key = p_day_key returning * into v_claim;
  return jsonb_build_object(
    'status', 'awarded', 'reward', v_reward, 'claimed_at', v_claim.claimed_at,
    'grant', v_grant, 'pity', v_pick
  );
end;
$$;

create or replace function public.claim_nutrition_meal_reward_atomic(
  p_user_id uuid,
  p_day_key date,
  p_reward jsonb,
  p_slots_snapshot jsonb,
  p_reward_non_xp jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.nutrition_daily_meal_claims%rowtype;
  v_type text;
  v_amount integer;
  v_leaves integer := 0;
  v_grant jsonb;
  v_pick jsonb;
  v_reward jsonb;
begin
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  select * into v_existing
  from public.nutrition_daily_meal_claims
  where user_id = p_user_id and day_key = p_day_key
  for update;

  if found then
    return jsonb_build_object(
      'status', 'already_claimed',
      'reward', coalesce(v_existing.reward_payload, jsonb_build_object('type', 'leaves', 'leaves', v_existing.leaves_awarded)),
      'leaves', v_existing.leaves_awarded,
      'claimed_at', v_existing.claimed_at,
      'slots_snapshot', v_existing.slots_snapshot
    );
  end if;

  -- Validate candidate shapes lightly before reserving; final reward chosen after insert.
  if p_reward is null or jsonb_typeof(p_reward) <> 'object' then
    raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
  end if;
  if p_reward_non_xp is null or jsonb_typeof(p_reward_non_xp) <> 'object' then
    raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
  end if;

  -- Reserve unique claim first so concurrent losers never touch pity.
  insert into public.nutrition_daily_meal_claims (
    user_id,
    day_key,
    claimed_at,
    leaves_awarded,
    slots_snapshot,
    reward_payload
  ) values (
    p_user_id,
    p_day_key,
    now(),
    0,
    coalesce(p_slots_snapshot, '[]'::jsonb),
    '{}'::jsonb
  )
  on conflict (user_id, day_key) do nothing
  returning * into v_existing;

  if not found then
    select * into v_existing
    from public.nutrition_daily_meal_claims
    where user_id = p_user_id and day_key = p_day_key;
    return jsonb_build_object(
      'status', 'already_claimed',
      'reward', coalesce(v_existing.reward_payload, jsonb_build_object('type', 'leaves', 'leaves', v_existing.leaves_awarded)),
      'leaves', v_existing.leaves_awarded,
      'claimed_at', v_existing.claimed_at,
      'slots_snapshot', v_existing.slots_snapshot
    );
  end if;

  v_pick := public.evolyn_pick_gift_reward_with_pity(p_user_id, p_reward, p_reward_non_xp);
  v_reward := v_pick->'reward';

  v_type := v_reward->>'type';
  if v_type = 'xp' then
    v_amount := coalesce((v_reward->>'xp')::integer, 0);
    if v_amount not in (25, 35, 50) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type = 'leaves' then
    v_amount := coalesce((v_reward->>'leaves')::integer, 0);
    if not (
      v_amount between 10 and 30
      or (coalesce((v_reward->>'fallback')::boolean, false) and v_amount = 1000)
    ) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
    v_leaves := v_amount;
  elsif v_type = 'golden' then
    v_amount := coalesce((v_reward->>'golden')::integer, 0);
    if not (
      v_amount between 1 and 3
      or (coalesce((v_reward->>'fallback')::boolean, false) and v_amount = 100)
    ) then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type = 'frozen' then
    if coalesce((v_reward->>'frozen')::integer, 0) <> 1 then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  elsif v_type in ('legendary_border', 'mythic_title', 'secret') then
    if nullif(trim(v_reward->>'cosmetic_id'), '') is null then
      raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
    end if;
  else
    raise exception using errcode = 'P0001', message = 'invalid_nutrition_gift_reward';
  end if;

  v_reward:=v_reward||jsonb_build_object('bonus_rewards',public.garden_grant_bonus(p_user_id,public.garden_roll_bonus(p_user_id,'nutrition')));
  update public.nutrition_daily_meal_claims
  set leaves_awarded = v_leaves, reward_payload = v_reward
  where user_id = p_user_id and day_key = p_day_key
  returning * into v_existing;

  if v_type = 'xp' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, v_amount, 0, 0, 0, 0, 0, null);
  elsif v_type = 'leaves' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_amount, 0, 0, null);
  elsif v_type = 'golden' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, v_amount, 0, null);
  elsif v_type = 'frozen' then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, 0, 0, 1, null);
  else
    v_grant := public.evolyn_apply_economy_delta(
      p_user_id, p_day_key, 0, 0, 0, 0, 0, 0, v_reward->>'cosmetic_id'
    );
  end if;

  return jsonb_build_object(
    'status', 'awarded',
    'reward', v_reward,
    'leaves', v_leaves,
    'claimed_at', v_existing.claimed_at,
    'slots_snapshot', v_existing.slots_snapshot,
    'grant', v_grant,
    'pity', v_pick
  );
end;
$$;

create or replace function public.claim_level_rewards(
  p_user_id uuid,
  p_track_version integer,
  p_rewards jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gam jsonb;
  v_cos jsonb;
  v_inv jsonb;
  v_pref jsonb;
  v_gems integer;
  v_lifetime_xp bigint;
  v_entry jsonb;
  v_item jsonb;
  v_level integer;
  v_xp_floor bigint;
  v_amount integer;
  v_type text;
  v_cosmetic_id text;
  v_fallback integer;
  v_inserted_count integer;
  v_inventory_items jsonb;
  v_frozen_current integer;
  v_frozen_added integer;
  v_frozen_discarded integer;
  v_claimed_levels jsonb := '[]'::jsonb;
  v_existing_levels jsonb := '[]'::jsonb;
  v_claimed_rewards jsonb := '[]'::jsonb;
  v_existing_rewards jsonb := '[]'::jsonb;
  v_total_leaves integer := 0;
  v_total_golden integer := 0;
  v_total_frozen integer := 0;
  v_total_fallback_leaves integer := 0;
  v_total_cosmetics jsonb := '[]'::jsonb;
  v_reward_leaves integer;
  v_reward_golden integer;
  v_reward_frozen integer;
  v_reward_fallback integer;
  v_reward_cosmetics jsonb;
  v_effective_reward jsonb;
  v_gift_rolls jsonb;
  v_gift_pair jsonb;
  v_gift_pick jsonb;
  v_gift_reward jsonb;
  v_drop jsonb;
  v_reward_xp integer;
  v_total_xp integer := 0;
  v_items_work jsonb;
  v_bonus jsonb;
  v_all_bonus jsonb;
  v_bonus_count integer;
  v_bonus_index integer;
  v_bonus_rewards jsonb:='[]'::jsonb;
begin
  if p_track_version is distinct from 1 then
    raise exception using errcode = 'P0001', message = 'unsupported_level_reward_track';
  end if;

  if jsonb_typeof(p_rewards) <> 'array' or jsonb_array_length(p_rewards) = 0 then
    raise exception using errcode = 'P0001', message = 'invalid_level_rewards_payload';
  end if;

  select
    coalesce(gamificacao, '{}'::jsonb),
    coalesce(cosmeticos, '{}'::jsonb),
    coalesce(inventario, '{"itens":[]}'::jsonb),
    coalesce(preferencias, '{}'::jsonb),
    greatest(0, coalesce(gems, 0))
  into v_gam, v_cos, v_inv, v_pref, v_gems
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'level_reward_profile_missing';
  end if;

  v_lifetime_xp := greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0));

  for v_entry in
    select value
    from jsonb_array_elements(p_rewards)
    order by (value->>'level')::integer
  loop
    v_level := coalesce((v_entry->>'level')::integer, 0);
    v_xp_floor := coalesce((v_entry->>'xpFloor')::bigint, -1);

    if v_level < 1 or v_level > 250 or v_xp_floor < 0 then
      raise exception using errcode = 'P0001', message = 'invalid_level_reward';
    end if;
    if v_lifetime_xp < v_xp_floor then
      raise exception using errcode = 'P0001', message = 'level_reward_locked';
    end if;
    if jsonb_typeof(v_entry->'items') <> 'array' or jsonb_array_length(v_entry->'items') = 0 then
      raise exception using errcode = 'P0001', message = 'invalid_level_reward_items';
    end if;

    insert into public.level_reward_claims (
      user_id,
      level,
      track_version,
      reward_snapshot
    ) values (
      p_user_id,
      v_level,
      p_track_version,
      v_entry
    )
    on conflict (user_id, level, track_version) do nothing;

    get diagnostics v_inserted_count = row_count;

    if v_inserted_count = 0 then
      v_existing_levels := v_existing_levels || jsonb_build_array(v_level);
      select v_existing_rewards || jsonb_build_array(reward_snapshot)
      into v_existing_rewards
      from public.level_reward_claims
      where user_id = p_user_id
        and level = v_level
        and track_version = p_track_version;
      continue;
    end if;

    v_reward_leaves := 0;
    v_reward_xp := 0;
    v_gift_rolls := '[]'::jsonb;
    v_items_work := coalesce(v_entry->'items', '[]'::jsonb);

    -- Mega Plant drops are RNG: each non-XP drop resets pity (pool has no XP today).
    if jsonb_typeof(v_entry->'megaPlant'->'drops') = 'array' then
      for v_drop in select value from jsonb_array_elements(v_entry->'megaPlant'->'drops')
      loop
        update public.profiles
        set gift_xp_pity_streak = 0, updated_at = now()
        where id = p_user_id;
      end loop;
    end if;

    -- Normal gift rolls share global pity; resolve under the same profile lock.
    if jsonb_typeof(v_entry->'giftCandidates') = 'array' then
      for v_gift_pair in select value from jsonb_array_elements(v_entry->'giftCandidates')
      loop
        v_gift_pick := public.evolyn_pick_gift_reward_with_pity(
          p_user_id,
          v_gift_pair->'candidate',
          v_gift_pair->'nonXp'
        );
        v_gift_reward := v_gift_pick->'reward';
        v_gift_rolls := v_gift_rolls || jsonb_build_array(v_gift_reward);

        if coalesce(v_gift_reward->>'type','') = 'xp' or coalesce((v_gift_reward->>'xp')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'xp',
            'amount', coalesce((v_gift_reward->>'xp')::integer, 0)
          ));
        elsif coalesce(v_gift_reward->>'type','') = 'leaves' or coalesce((v_gift_reward->>'leaves')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'leaves',
            'amount', coalesce((v_gift_reward->>'leaves')::integer, 0)
          ));
        elsif coalesce(v_gift_reward->>'type','') = 'golden' or coalesce((v_gift_reward->>'golden')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'golden_leaves',
            'amount', coalesce((v_gift_reward->>'golden')::integer, 0)
          ));
        elsif coalesce(v_gift_reward->>'type','') = 'frozen' or coalesce((v_gift_reward->>'frozen')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'frozen_streak',
            'amount', coalesce((v_gift_reward->>'frozen')::integer, 0),
            'fallbackLeaves', 25
          ));
        elsif nullif(trim(v_gift_reward->>'cosmetic_id'), '') is not null then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'cosmetic',
            'cosmeticId', v_gift_reward->>'cosmetic_id',
            'fallbackLeaves', 1000
          ));
        end if;
      end loop;
    end if;

    v_reward_golden := 0;
    v_reward_frozen := 0;
    v_reward_fallback := 0;
    v_reward_cosmetics := '[]'::jsonb;

    for v_item in select value from jsonb_array_elements(v_items_work)
    loop
      v_type := coalesce(v_item->>'type', '');
      v_amount := greatest(0, coalesce((v_item->>'amount')::integer, 0));

      if v_type = 'leaves' then
        v_reward_leaves := v_reward_leaves + v_amount;
      elsif v_type = 'golden_leaves' then
        v_reward_golden := v_reward_golden + v_amount;
      elsif v_type = 'frozen_streak' then
        v_fallback := greatest(0, coalesce((v_item->>'fallbackLeaves')::integer, 0));
        select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
        into v_frozen_current
        from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
        where item->>'item_id' in ('frozen_streak', 'energy_drink');

        v_frozen_added := least(v_amount, greatest(0, 99 - v_frozen_current));
        v_frozen_discarded := v_amount - v_frozen_added;

        select coalesce(jsonb_agg(item), '[]'::jsonb)
        into v_inventory_items
        from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
        where item->>'item_id' not in ('frozen_streak', 'energy_drink');

        if v_frozen_current + v_frozen_added > 0 then
          v_inventory_items := v_inventory_items || jsonb_build_array(
            jsonb_build_object(
              'item_id', 'frozen_streak',
              'quantidade', v_frozen_current + v_frozen_added
            )
          );
        end if;
        v_inv := jsonb_set(v_inv, '{itens}', v_inventory_items, true);
        v_reward_frozen := v_reward_frozen + v_frozen_added;

        if v_frozen_discarded > 0 then
          v_reward_fallback := v_reward_fallback +
            floor((v_fallback::numeric * v_frozen_discarded) / greatest(1, v_amount))::integer;
        end if;
      elsif v_type = 'xp' then
        v_gam := jsonb_set(
          v_gam,
          '{nivel_xp}',
          to_jsonb(greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0) + v_amount)),
          true
        );
        v_reward_xp := v_reward_xp + v_amount;
      elsif v_type = 'cosmetic' then
        v_cosmetic_id := nullif(trim(v_item->>'cosmeticId'), '');
        v_fallback := greatest(0, coalesce((v_item->>'fallbackLeaves')::integer, 0));
        if v_cosmetic_id is null then
          raise exception using errcode = 'P0001', message = 'invalid_level_reward_cosmetic';
        end if;

        if exists (
          select 1
          from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id)
          where owned.id = v_cosmetic_id
        ) then
          v_reward_fallback := v_reward_fallback + v_fallback;
        else
          v_cos := jsonb_set(
            v_cos,
            '{desbloqueados}',
            coalesce(v_cos->'desbloqueados', '[]'::jsonb) || jsonb_build_array(v_cosmetic_id),
            true
          );
          v_cos := jsonb_set(
            v_cos,
            '{desbloqueios_pendentes}',
            coalesce(v_cos->'desbloqueios_pendentes', '[]'::jsonb) || jsonb_build_array(v_cosmetic_id),
            true
          );
          v_pref := jsonb_set(
            v_pref,
            '{unseen_cosmetic_ids}',
            coalesce(v_pref->'unseen_cosmetic_ids', '[]'::jsonb) || jsonb_build_array(v_cosmetic_id),
            true
          );
          v_reward_cosmetics := v_reward_cosmetics || jsonb_build_array(v_cosmetic_id);
        end if;
      else
        raise exception using errcode = 'P0001', message = 'unsupported_level_reward_type';
      end if;
    end loop;

    v_reward_leaves := v_reward_leaves + v_reward_fallback;
    v_total_leaves := v_total_leaves + v_reward_leaves;
    v_total_golden := v_total_golden + v_reward_golden;
    v_total_frozen := v_total_frozen + v_reward_frozen;
    v_total_fallback_leaves := v_total_fallback_leaves + v_reward_fallback;
    v_total_xp := v_total_xp + v_reward_xp;
    v_total_cosmetics := v_total_cosmetics || v_reward_cosmetics;

    v_effective_reward := (v_entry - 'giftCandidates') || jsonb_build_object(
      'giftRolls', v_gift_rolls,
      'grant', jsonb_build_object(
        'leaves', v_reward_leaves,
        'goldenLeaves', v_reward_golden,
        'frozenStreak', v_reward_frozen,
        'fallbackLeaves', v_reward_fallback,
        'cosmeticIds', v_reward_cosmetics,
        'xp', v_reward_xp
      )
    );

    update public.level_reward_claims
    set reward_snapshot = v_effective_reward
    where user_id = p_user_id
      and level = v_level
      and track_version = p_track_version;

    v_claimed_levels := v_claimed_levels || jsonb_build_array(v_level);
    v_claimed_rewards := v_claimed_rewards || jsonb_build_array(v_effective_reward);
  end loop;

  if jsonb_array_length(v_claimed_levels) > 0 then
    if v_total_leaves > 0 then
      v_cos := jsonb_set(
        v_cos,
        '{moedas}',
        to_jsonb(greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + v_total_leaves),
        true
      );
      v_cos := jsonb_set(
        v_cos,
        '{moedas_total_ganhas}',
        to_jsonb(greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::integer, 0)) + v_total_leaves),
        true
      );
    end if;

    update public.profiles
    set
      gamificacao = v_gam,
      cosmeticos = v_cos,
      inventario = v_inv,
      preferencias = v_pref,
      gems = v_gems + v_total_golden,
      updated_at = now()
    where id = p_user_id;
  end if;

  -- Apply collection grants after the final profile snapshot write.
  -- This avoids overwriting new cosmetic ownership or compensation balances.
  for v_effective_reward in select value from jsonb_array_elements(v_claimed_rewards) loop
    v_all_bonus:='[]'::jsonb;
    v_bonus_count:=case when jsonb_typeof(v_effective_reward->'megaPlant'->'drops')='array' then 1
      else jsonb_array_length(coalesce(v_effective_reward->'giftRolls','[]'::jsonb)) end;
    for v_bonus_index in 1..v_bonus_count loop
      v_bonus:=public.garden_grant_bonus(p_user_id,public.garden_roll_bonus(p_user_id,
        case when jsonb_typeof(v_effective_reward->'megaPlant'->'drops')='array' then 'mega' else 'level' end));
      v_all_bonus:=v_all_bonus||v_bonus;
      select v_total_leaves + coalesce(sum((b->>'amount')::integer),0) into v_total_leaves
        from jsonb_array_elements(v_bonus) b where b->>'type'='leaves';
    end loop;
    v_effective_reward:=v_effective_reward||jsonb_build_object('bonus_rewards',v_all_bonus);
    update public.level_reward_claims set reward_snapshot=v_effective_reward
      where user_id=p_user_id and level=(v_effective_reward->>'level')::integer and track_version=p_track_version;
    v_bonus_rewards:=v_bonus_rewards||jsonb_build_array(v_effective_reward);
  end loop;
  v_claimed_rewards:=v_bonus_rewards;
  return jsonb_build_object(
    'status', case
      when jsonb_array_length(v_claimed_levels) > 0 then 'awarded'
      else 'already_claimed'
    end,
    'claimed_levels', v_claimed_levels,
    'already_claimed_levels', v_existing_levels,
    'rewards', v_claimed_rewards || v_existing_rewards,
    'summary', jsonb_build_object(
      'leaves', v_total_leaves,
      'goldenLeaves', v_total_golden,
      'frozenStreak', v_total_frozen,
      'fallbackLeaves', v_total_fallback_leaves,
      'cosmeticIds', v_total_cosmetics,
      'xp', v_total_xp
    )
  );
end;
$$;

create or replace function public.claim_myplant_gift_atomic(
  p_user_id uuid,
  p_day_key date,
  p_gift_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gift public.plant_gifts%rowtype;
  v_leaves integer;
  v_golden integer;
  v_grant jsonb;
  v_receipt jsonb;
  v_bonus jsonb;
  v_rewards jsonb;
  v_slot smallint;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_gift from public.plant_gifts
  where id = p_gift_id and user_id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'myplant_gift_not_found';
  end if;
  if v_gift.status = 'claimed' then
    return v_gift.claim_receipt || jsonb_build_object('status', 'already_claimed');
  end if;

  v_leaves := coalesce((v_gift.reward_payload->>'leaves')::integer, 0);
  v_golden := coalesce((v_gift.reward_payload->>'golden_leaves')::integer, 0);
  if v_leaves < 0 or v_leaves > 100000 or v_golden < 0 or v_golden > 1000
     or (v_leaves = 0 and v_golden = 0 and jsonb_array_length(coalesce(v_gift.reward_payload->'bonus_rewards','[]'::jsonb))=0) then
    raise exception using errcode = 'P0001', message = 'invalid_myplant_gift_reward';
  end if;

  v_grant := public.evolyn_apply_economy_delta(
    p_user_id, p_day_key, 0, 0, 0, v_leaves, v_golden, 0, null
  );
  v_bonus:=public.garden_grant_bonus(p_user_id,coalesce(v_gift.reward_payload->'bonus_rewards','[]'::jsonb));
  v_rewards:=case when v_leaves>0 then jsonb_build_array(jsonb_build_object('type','leaves','amount',v_leaves)) else '[]'::jsonb end
    ||case when v_golden>0 then jsonb_build_array(jsonb_build_object('type','golden_leaves','amount',v_golden)) else '[]'::jsonb end||v_bonus;
  select v_leaves + coalesce(sum((b->>'amount')::integer),0) into v_leaves
    from jsonb_array_elements(v_bonus) b where b->>'type'='leaves';
  v_receipt := jsonb_build_object('rewards',v_rewards,
    'status', 'claimed',
    'gift', jsonb_build_object(
      'id', v_gift.id,
      'kind', v_gift.gift_kind,
      'source', v_gift.source_kind,
      'reward_day', v_gift.growth_reward_day,
      'created_at', v_gift.created_at
    ),
    'reward', jsonb_build_object('leaves', v_leaves, 'golden_leaves', v_golden),
    'grant', v_grant
  );
  update public.plant_gifts set
    status = 'claimed',
    claim_idempotency_key = p_idempotency_key,
    claim_receipt = v_receipt,
    claimed_at = pg_catalog.now()
  where id = v_gift.id;

  delete from public.plant_collection_reservations where gift_id=v_gift.id;
  select slot into v_slot from generate_series(0,5) slot where not exists(
    select 1 from public.plant_gifts where user_plant_id=v_gift.user_plant_id and status='pending' and ground_slot=slot) order by slot limit 1;
  if v_slot is not null then
    update public.plant_gifts set ground_slot=v_slot where id=(select id from public.plant_gifts
      where user_plant_id=v_gift.user_plant_id and status='pending' and ground_slot is null order by created_at,id limit 1);
  end if;
  if v_gift.growth_reward_day is not null then
    update public.plant_growth_reward_claims set
      reward_snapshot = v_receipt,
      claimed_at = pg_catalog.now()
    where user_plant_id = v_gift.user_plant_id and reward_day = v_gift.growth_reward_day;
    if not found then
      raise exception using errcode = 'P0001', message = 'myplant_growth_entitlement_missing';
    end if;
  end if;

  return v_receipt;
end;
$$;

CREATE OR REPLACE FUNCTION public.activate_myplant_boost_v2_atomic(p_user_id uuid, p_action text, p_idempotency_key uuid, p_plant_id uuid, p_revision bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_existing public.plant_boost_executions%rowtype;
  v_home jsonb;
  v_boost public.plant_boost_state%rowtype;
  v_plant public.user_plants%rowtype;
  v_duration integer;
  v_status text := 'activated';
  v_result jsonb;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_existing from public.plant_boost_executions where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then if v_existing.action<>p_action or (p_plant_id is not null and v_existing.user_plant_id<>p_plant_id) then raise exception 'idempotency_payload_changed'; end if; return v_existing.result_snapshot || jsonb_build_object('status', 'already_applied'); end if;
  if p_action not in ('free', 'butterfly', 'rewarded') then raise exception using errcode = '22023', message = 'invalid_boost_action'; end if;
  perform public.myplant_assert_active(p_user_id,p_plant_id,p_revision);
  v_home := public.myplant_home_atomic(p_user_id, (now() at time zone 'America/Sao_Paulo')::date);
  select * into v_boost from public.plant_boost_state where user_id = p_user_id for update;
  select * into v_plant from public.user_plants where user_id = p_user_id and equipped;
  if v_boost.boost_until > now() then
    v_status := 'already_active';
  elsif p_action = 'free' and v_boost.free_used then
    v_status := 'free_already_used';
  elsif p_action = 'rewarded' and v_boost.rewarded_ads_used >= 3 then
    v_status := 'rewarded_limit_reached';
  elsif p_action = 'butterfly' and not v_boost.butterfly_available then
    v_status := 'butterfly_unavailable';
  else
    v_duration := case when p_action = 'free' then 900 else 300 end;
    update public.plant_boost_state set
      free_used = free_used or p_action = 'free', boost_until = now() + make_interval(secs => v_duration),
      last_source = p_action, boost_multiplier = case when p_action = 'free' then 2 else 3 end,
      rewarded_ads_used = rewarded_ads_used + case when p_action = 'rewarded' then 1 else 0 end,
      butterfly_available = case when p_action = 'butterfly' then false else butterfly_available end,
      butterfly_next_check_at = case when p_action = 'butterfly' then now() + interval '15 hours' else butterfly_next_check_at end,
      updated_at = now() where user_id = p_user_id returning * into v_boost;
  end if;
  v_result := jsonb_build_object('status', v_status, 'boost_until', v_boost.boost_until,
    'active', coalesce(v_boost.boost_until > now(), false), 'multiplier', case when v_boost.boost_until > now() then v_boost.boost_multiplier else 1 end,
    'free_used_today', v_boost.free_used, 'rewarded_ads_used', v_boost.rewarded_ads_used,
    'rewarded_ads_remaining', 3 - v_boost.rewarded_ads_used, 'butterfly_available', v_boost.butterfly_available,
    'butterfly_next_check_at', v_boost.butterfly_next_check_at);
  insert into public.plant_boost_executions(user_id, idempotency_key, user_plant_id, action, day_key, duration_seconds, result_snapshot)
    values (p_user_id, p_idempotency_key, v_plant.id, p_action, (now() at time zone 'America/Sao_Paulo')::date,
      greatest(1, coalesce(v_duration, 0)), v_result);
  return v_result;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.activate_myplant_boost_atomic(p_user_id uuid, p_action text, p_idempotency_key uuid)
 returns jsonb language sql security invoker set search_path='' as $$ select public.activate_myplant_boost_v2_atomic(p_user_id,p_action,p_idempotency_key,null,null); $$;

create or replace function public.harvest_myplant_pending_leaves_v2_atomic(
  p_user_id uuid,
  p_day_key date,
  p_leaf_ids uuid[],
  p_idempotency_key uuid
, p_plant_id uuid, p_revision bigint)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_existing public.plant_passive_harvest_executions%rowtype;
  v_plant public.user_plants%rowtype;
  v_selected_ids uuid[];
  v_requested_count integer;
  v_unique_count integer;
  v_common integer := 0;
  v_golden integer := 0;
  v_grant jsonb := '{}'::jsonb;
  v_result jsonb;
  v_deleted integer := 0;
begin
  if p_user_id is null or p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'invalid_harvest_request';
  end if;
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_existing from public.plant_passive_harvest_executions
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then if (p_plant_id is not null and v_existing.user_plant_id<>p_plant_id) or (select array_agg(id order by id) from unnest(v_existing.leaf_ids) id) is distinct from (select array_agg(id order by id) from unnest(p_leaf_ids) id) then raise exception 'idempotency_payload_changed'; end if; return v_existing.result_snapshot || jsonb_build_object('status', 'already_claimed'); end if;

  if p_leaf_ids is null or cardinality(p_leaf_ids) < 1 or cardinality(p_leaf_ids) > 100
     or exists (select 1 from unnest(p_leaf_ids) as requested(id) where requested.id is null) then
    raise exception using errcode = '22023', message = 'invalid_harvest_request';
  end if;
  select count(distinct requested.id)::integer into v_unique_count
  from unnest(p_leaf_ids) as requested(id);
  if v_unique_count <> cardinality(p_leaf_ids) then
    raise exception using errcode = '22023', message = 'duplicate_harvest_leaf';
  end if;

  perform public.myplant_assert_active(p_user_id,p_plant_id,p_revision);
  perform public.myplant_home_atomic(p_user_id, p_day_key);
  select * into v_plant from public.user_plants where user_id = p_user_id and equipped for update;
  if v_plant.id is null then raise exception using errcode = 'P0001', message = 'plant_missing'; end if;

  with selected as (
    select id, tone
    from public.plant_pending_leaves
    where user_id = p_user_id and user_plant_id = v_plant.id and id = any(p_leaf_ids)
    order by id
    for update
  )
  select count(*)::integer,
         count(*) filter (where tone = 'common')::integer,
         count(*) filter (where tone = 'golden')::integer,
         coalesce(array_agg(id order by id), '{}'::uuid[])
  into v_requested_count, v_common, v_golden, v_selected_ids
  from selected;
  if v_requested_count <> cardinality(p_leaf_ids) then
    raise exception using errcode = 'P0001', message = 'pending_leaf_unavailable';
  end if;

  delete from public.plant_pending_leaves
  where user_id = p_user_id and user_plant_id = v_plant.id and id = any(v_selected_ids);
  get diagnostics v_deleted = row_count;
  if v_deleted <> v_requested_count then
    raise exception using errcode = '40001', message = 'pending_leaf_changed';
  end if;

  v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_common, v_golden, 0, null);
  v_result := jsonb_build_object('status', 'claimed', 'leaves', v_common,
    'golden_leaves', v_golden, 'claimed_leaf_ids', v_selected_ids, 'grant', v_grant);
  insert into public.plant_passive_harvest_executions(
    user_id, idempotency_key, user_plant_id, leaf_ids, leaves_awarded,
    golden_leaves_awarded, result_snapshot
  ) values (
    p_user_id, p_idempotency_key, v_plant.id, v_selected_ids, v_common,
    v_golden, v_result
  );
  return v_result;
end;
$$;

create or replace function public.harvest_myplant_pending_leaves_atomic(
  p_user_id uuid,
  p_day_key date,
  p_leaf_ids uuid[],
  p_idempotency_key uuid
)
returns jsonb language sql security invoker set search_path='' as $$ select public.harvest_myplant_pending_leaves_v2_atomic(p_user_id,p_day_key,p_leaf_ids,p_idempotency_key,null,null); $$;

create or replace function public.claim_myplant_passive_v2_atomic(p_user_id uuid, p_day_key date, p_idempotency_key uuid, p_plant_id uuid, p_revision bigint)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_existing public.plant_passive_claim_executions%rowtype;
  v_plant public.user_plants%rowtype;
  v_wallet public.plant_passive_wallet%rowtype;
  v_common integer := 0;
  v_golden integer := 0;
  v_grant jsonb := '{}'::jsonb;
  v_result jsonb;
begin
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));
  select * into v_existing from public.plant_passive_claim_executions
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then if p_plant_id is not null and v_existing.user_plant_id<>p_plant_id then raise exception 'idempotency_payload_changed'; end if; return v_existing.result_snapshot || jsonb_build_object('status', 'already_claimed'); end if;

  perform public.myplant_assert_active(p_user_id,p_plant_id,p_revision);
  perform public.myplant_home_atomic(p_user_id, p_day_key);
  select * into v_plant from public.user_plants where user_id = p_user_id and equipped for update;
  if v_plant.id is null then raise exception using errcode = 'P0001', message = 'plant_missing'; end if;
  select * into v_wallet from public.plant_passive_wallet where user_plant_id = v_plant.id for update;

  select count(*) filter (where tone = 'common')::integer,
         count(*) filter (where tone = 'golden')::integer
  into v_common, v_golden
  from public.plant_pending_leaves where user_plant_id = v_plant.id;
  delete from public.plant_pending_leaves where user_plant_id = v_plant.id;

  if v_common + v_golden > 0 then
    v_grant := public.evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_common, v_golden, 0, null);
  end if;
  v_result := jsonb_build_object('status', 'claimed', 'leaves', v_common, 'golden_leaves', v_golden, 'grant', v_grant);
  insert into public.plant_passive_claim_executions(user_id, idempotency_key, user_plant_id, leaves_awarded, golden_leaves_awarded, result_snapshot)
  values (p_user_id, p_idempotency_key, v_plant.id, v_common, v_golden, v_result);
  return v_result;
end;
$$;

create or replace function public.claim_myplant_passive_atomic(p_user_id uuid, p_day_key date, p_idempotency_key uuid)
returns jsonb language sql security invoker set search_path='' as $$ select public.claim_myplant_passive_v2_atomic(p_user_id,p_day_key,p_idempotency_key,null,null); $$;

create or replace function public.purchase_myplant_phrase_slot_atomic(
  p_user_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.plant_phrase_slot_purchases%rowtype;
  v_profile public.profiles%rowtype;
  v_settings public.user_plant_settings%rowtype;
  v_currency text;
  v_amount integer;
  v_slot integer;
  v_balance integer;
  v_cosmeticos jsonb;
  v_result jsonb;
begin
  if p_user_id is null or p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'invalid_phrase_slot_purchase';
  end if;

  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 7319));

  select * into v_existing
  from public.plant_phrase_slot_purchases
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return v_existing.result_snapshot || jsonb_build_object('status', 'already_applied');
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_missing';
  end if;

  insert into public.user_plant_settings (user_id) values (p_user_id) on conflict do nothing;
  select * into v_settings from public.user_plant_settings where user_id = p_user_id for update;
  v_slot := v_settings.custom_phrase_capacity + 1;
  if v_slot > 15 then
    return jsonb_build_object('status', 'max_capacity', 'phrase_capacity', v_settings.custom_phrase_capacity);
  end if;

  select currency, amount into v_currency, v_amount
  from public.plant_phrase_slot_prices where slot = v_slot;
  if not found then
    raise exception using errcode = 'P0001', message = 'phrase_slot_price_missing';
  end if;

  if v_currency = 'leaves' then
    v_cosmeticos := coalesce(v_profile.cosmeticos, '{}'::jsonb);
    v_balance := greatest(0, coalesce((v_cosmeticos->>'moedas')::integer, 0));
  else
    v_balance := greatest(0, coalesce(v_profile.gems, 0));
  end if;
  if v_balance < v_amount then
    return jsonb_build_object(
      'status', 'insufficient_balance', 'slot', v_slot, 'currency', v_currency,
      'amount', v_amount, 'balance_after', v_balance,
      'phrase_capacity', v_settings.custom_phrase_capacity
    );
  end if;

  v_balance := v_balance - v_amount;
  if v_currency = 'leaves' then
    v_cosmeticos := pg_catalog.jsonb_set(v_cosmeticos, '{moedas}', pg_catalog.to_jsonb(v_balance), true);
    update public.profiles set cosmeticos = v_cosmeticos, updated_at = pg_catalog.now()
    where id = p_user_id;
  else
    update public.profiles set gems = v_balance, updated_at = pg_catalog.now()
    where id = p_user_id;
  end if;

  update public.user_plant_settings set
    custom_phrase_capacity = v_slot,
    updated_at = pg_catalog.now()
  where user_id = p_user_id returning * into v_settings;

  v_result := pg_catalog.jsonb_build_object(
    'status', 'purchased', 'slot', v_slot, 'currency', v_currency,
    'amount', v_amount, 'spent', v_amount, 'balance_after', v_balance,
    'phrase_capacity', v_settings.custom_phrase_capacity
  );
  insert into public.plant_phrase_slot_purchases (
    user_id, idempotency_key, slot, currency, amount, result_snapshot
  ) values (p_user_id, p_idempotency_key, v_slot, v_currency, v_amount, v_result);

  return v_result;
end;
$$;

create or replace function public.claim_myplant_growth_reward_atomic(p_user_id uuid,p_day_key date,p_reward_day integer,p_idempotency_key uuid)
returns jsonb language sql security invoker set search_path='' as $$ select public.claim_myplant_growth_v2_atomic(p_user_id,p_day_key,p_reward_day,p_idempotency_key,null); $$;

create or replace function public.claim_myplant_growth_gift_atomic(p_user_id uuid,p_day_key date,p_reward_day integer,p_idempotency_key uuid)
returns jsonb language sql security invoker set search_path='' as $$ select public.claim_myplant_growth_v2_atomic(p_user_id,p_day_key,p_reward_day,p_idempotency_key,null); $$;

do $$ declare f record; begin
 for f in select p.oid::regprocedure signature from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any(array['activate_myplant_boost_atomic','activate_myplant_boost_v2_atomic','activate_myplant_species_atomic','claim_level_rewards','claim_myplant_gift_atomic','claim_myplant_growth_gift_atomic','claim_myplant_growth_reward_atomic','claim_myplant_growth_v2_atomic','claim_myplant_passive_atomic','claim_myplant_passive_v2_atomic','claim_nutrition_meal_reward_atomic','ensure_myplant_initialized_atomic','evolyn_claim_daily_gift_atomic_impl','garden_assign_gift_slot','garden_grant_bonus','garden_owns_item','garden_prepare_gift_bonus','garden_roll_bonus','harvest_myplant_pending_leaves_atomic','harvest_myplant_pending_leaves_v2_atomic','myplant_assert_active','myplant_home_atomic','purchase_garden_item_atomic','purchase_myplant_phrase_slot_atomic','water_myplant_atomic','water_myplant_v2_atomic']) loop
 execute format('revoke all on function %s from public,anon,authenticated',f.signature);
 execute format('grant execute on function %s to service_role',f.signature);
 end loop;
end $$;
