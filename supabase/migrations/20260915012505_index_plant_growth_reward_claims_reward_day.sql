-- Supports FK validation and reward catalog maintenance without scanning claims by user first.
create index if not exists plant_growth_reward_claims_reward_day_idx
  on public.plant_growth_reward_claims (reward_day);
