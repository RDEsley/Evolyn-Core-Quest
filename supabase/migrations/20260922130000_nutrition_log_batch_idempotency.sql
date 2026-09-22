-- Durable idempotency for nutrition batch writes.
-- The Express API uses service_role; clients never receive direct table access.
create table if not exists public.nutrition_log_batch_idempotency (
  user_id uuid not null references public.profiles(id) on delete cascade,
  idempotency_key text not null check (char_length(idempotency_key) between 1 and 80),
  request_hash text not null check (char_length(request_hash) = 64),
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  response jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

alter table public.nutrition_log_batch_idempotency enable row level security;
revoke all on table public.nutrition_log_batch_idempotency from public, anon, authenticated;
grant all on table public.nutrition_log_batch_idempotency to service_role;

create index if not exists nutrition_log_batch_idempotency_updated_idx
  on public.nutrition_log_batch_idempotency (updated_at);
