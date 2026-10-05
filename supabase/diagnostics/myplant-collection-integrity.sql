-- Read-only garden rollout checks. No profile data or repairs.
select jsonb_build_object(
  'enabled', (select enabled from public.plant_collection_config),
  'catalog', (select count(*) from public.plant_collection_catalog),
  'species', (select count(*) from public.plant_species),
  'track_v1', (select count(*) from public.plant_species_reward_tracks where track_version = 1),
  'track_v2', (select count(*) from public.plant_species_reward_tracks where track_version = 2),
  'duplicate_species', (select count(*) from (
    select user_id, species_id from public.user_plants group by 1, 2 having count(*) > 1
  ) x),
  'equipped', (select count(*) from (
    select user_id from public.user_plants group by user_id having count(*) filter (where equipped) <> 1
  ) x),
  'invalid_age', (select count(*) from public.user_plants
    where active_seconds_total < 0 or equipped <> (active_since is not null)),
  'invalid_growth', (select count(*) from public.user_plants where growth_day not between 0 and 30),
  'care_owner', (select count(*) from public.plant_account_care_days c
    join public.user_plants p on p.id = c.care_plant_id where c.user_id <> p.user_id),
  'gift_slot_duplicate', (select count(*) from (
    select user_plant_id, ground_slot from public.plant_gifts
    where status = 'pending' and ground_slot is not null group by 1, 2 having count(*) > 1
  ) x),
  'invalid_reservation', (select count(*) from public.plant_collection_reservations r
    join public.plant_gifts g on g.id = r.gift_id where g.user_id <> r.user_id or g.status <> 'pending'),
  'public_table_grants', (select count(*) from information_schema.role_table_grants
    where table_name = any(array['plant_collection_config', 'plant_collection_catalog', 'plant_collection_state',
      'plant_account_care_days', 'plant_collection_operations', 'plant_collection_reservations', 'plant_species_reward_tracks'])
    and grantee in ('anon', 'authenticated')),
  'rls_disabled', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = any(array['plant_collection_config', 'plant_collection_catalog',
      'plant_collection_state', 'plant_account_care_days', 'plant_collection_operations',
      'plant_collection_reservations', 'plant_species_reward_tracks']) and not c.relrowsecurity),
  'public_rpc_grants', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = any(array['purchase_garden_item_atomic', 'activate_myplant_species_atomic',
      'garden_roll_bonus', 'garden_grant_bonus', 'water_myplant_v2_atomic', 'harvest_myplant_pending_leaves_v2_atomic',
      'activate_myplant_boost_v2_atomic', 'claim_myplant_growth_v2_atomic', 'myplant_assert_active'])
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')))
) as garden_checks;
