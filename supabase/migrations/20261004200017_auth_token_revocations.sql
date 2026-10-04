-- Revokes existing and new Bearer tokens without persisting the token itself.
create table public.auth_token_revocations (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz not null default now()
);
alter table public.auth_token_revocations enable row level security;
revoke all on table public.auth_token_revocations from public, anon, authenticated;
revoke all on table public.auth_token_revocations from service_role;
grant select, insert on table public.auth_token_revocations to service_role;
create index auth_token_revocations_expiry_idx on public.auth_token_revocations (expires_at);

-- An expired token is already rejected by JWT verification; only then remove its tombstone.
select cron.schedule('evolyn-auth-revocations-retention', '23 4 * * *',
  $$delete from public.auth_token_revocations where expires_at < now()$$);
