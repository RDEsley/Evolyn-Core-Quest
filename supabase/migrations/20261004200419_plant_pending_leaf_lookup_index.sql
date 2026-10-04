-- myplant_home_atomic counts and lists by plant alone; owner-first index cannot cover it.
-- Also supports the user_plants FK cascade. Retain existing indexes.
create index plant_pending_leaves_plant_created_idx
  on public.plant_pending_leaves (user_plant_id, created_at, id);
