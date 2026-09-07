-- Workout XP variável (100–150): 1 recompensa diária autoritativa por usuário/dia SP.
-- Espelha daily_reward_claims — acesso via service_role (Express JWT).

create table if not exists public.daily_workout_rewards (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day_key date not null,
  xp_awarded integer not null
    check (xp_awarded >= 100 and xp_awarded <= 150),
  workout_history_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, day_key)
);

create index if not exists daily_workout_rewards_user_day_idx
  on public.daily_workout_rewards (user_id, day_key desc);

alter table public.daily_workout_rewards enable row level security;
revoke all on table public.daily_workout_rewards from anon, authenticated, public;
grant all on table public.daily_workout_rewards to service_role;
