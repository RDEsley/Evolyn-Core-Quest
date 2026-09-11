-- P0: um endpoint Web Push = um único dono global.
-- Deduplica linhas existentes (mantém o row mais recentemente atualizado),
-- limpa delivery log órfão via ON DELETE CASCADE, e troca a unicidade.

-- 1) Remover duplicatas por endpoint (fica o mais recente; empate → id maior).
delete from public.push_subscriptions a
using public.push_subscriptions b
where a.endpoint = b.endpoint
  and (
    a.atualizada_em < b.atualizada_em
    or (a.atualizada_em = b.atualizada_em and a.id < b.id)
  );

-- 2) Trocar unique (user_id, endpoint) por unique (endpoint).
alter table public.push_subscriptions
  drop constraint if exists push_subscriptions_user_id_endpoint_key;

create unique index if not exists push_subscriptions_endpoint_uidx
  on public.push_subscriptions (endpoint);

comment on index public.push_subscriptions_endpoint_uidx is
  'Endpoint físico pertence a no máximo uma conta (anti cross-account).';
