-- Economy 2.0 — Presente Diário (1 claim / usuário / dia SP).
-- Acesso via service_role (Express JWT), espelhando quest_claims / active_days.

create table if not exists public.daily_reward_claims (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day_key date not null,
  unlocked_at timestamptz not null default now(),
  claimed_at timestamptz,
  reward_type text,
  reward_payload jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, day_key)
);

create index if not exists daily_reward_claims_user_day_idx
  on public.daily_reward_claims (user_id, day_key desc);

alter table public.daily_reward_claims enable row level security;
revoke all on table public.daily_reward_claims from anon, authenticated, public;
grant all on table public.daily_reward_claims to service_role;
