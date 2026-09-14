-- Scaffold seguro do Level Pass (premium) — sem pagamento real nesta rodada.
-- Não altera entitlements V1 free do caminho de evolução.

alter table public.profiles
  add column if not exists has_level_pass boolean not null default false;

comment on column public.profiles.has_level_pass is
  'Entitlement server-side do Level Pass. Nunca confiar em flag do client.';

create table if not exists public.level_pass_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null default 'unconfigured',
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'canceled', 'refunded')),
  idempotency_key text not null,
  amount_cents integer,
  currency text default 'BRL',
  provider_ref text,
  metadata jsonb not null default '{}'::jsonb,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  unique (idempotency_key)
);

create index if not exists idx_level_pass_orders_user
  on public.level_pass_orders (user_id, criada_em desc);

alter table public.level_pass_orders enable row level security;
revoke all on table public.level_pass_orders from anon, authenticated, public;

comment on table public.level_pass_orders is
  'Ledger de pedidos do Level Pass. Entitlement só após provider/webhook confirmado.';
