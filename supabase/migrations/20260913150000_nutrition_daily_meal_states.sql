-- Estado diário por slot de refeição (ex.: pulada hoje). Não substitui food_logs para recompensa.

create table if not exists public.nutrition_daily_meal_states (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day_key date not null,
  meal_type text not null,
  status text not null check (status = 'skipped'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint nutrition_daily_meal_states_pkey primary key (user_id, day_key, meal_type)
);

create index if not exists nutrition_daily_meal_states_day_idx
  on public.nutrition_daily_meal_states (day_key desc);

alter table public.nutrition_daily_meal_states enable row level security;
revoke all on table public.nutrition_daily_meal_states from anon, authenticated, public;
grant all on table public.nutrition_daily_meal_states to service_role;
