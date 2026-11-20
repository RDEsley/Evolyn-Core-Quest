-- Verificação de email por código (enviado pelo Supabase Auth). A conta do Evolyn continua no
-- login próprio; o Supabase Auth só entrega e confere o código.
-- `required`: contas criadas depois desta entrega precisam verificar para usar o app.
-- Contas antigas não têm linha (ou têm required=false) e só recebem o aviso no perfil.

create table if not exists public.email_verification_status (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  required boolean not null default false,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.email_verification_status enable row level security;
revoke all on public.email_verification_status from anon, authenticated;
