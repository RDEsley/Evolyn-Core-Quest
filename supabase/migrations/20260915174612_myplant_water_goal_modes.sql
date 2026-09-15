-- Persiste a origem da meta hídrica sem alterar o valor efetivo usado pela rega.
alter table public.user_plant_settings
  add column if not exists water_goal_mode text not null default 'standard';

alter table public.user_plant_settings
  drop constraint if exists user_plant_settings_water_goal_mode_check;

alter table public.user_plant_settings
  add constraint user_plant_settings_water_goal_mode_check
  check (water_goal_mode in ('standard', 'custom', 'recommended'));
