-- Fotos de perfil no próprio Postgres (antes: Supabase Storage). Servidas por GET /api/avatars/:userId.
create table public.profile_avatars (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  data bytea not null check (octet_length(data) between 1 and 1500000),
  updated_at timestamptz not null default now()
);

-- As regras de dia do app contam com sessões em UTC (padrão que o Supabase já usava).
do $$ begin execute format('alter database %I set timezone to ''UTC''', current_database()); end $$;
