-- Blocos da Rotina criados a partir dos planos de Treino e Alimentação.
-- `plan_ref` identifica a origem (ex.: 'nutrition:lunch', 'training') para atualizar o mesmo bloco
-- quando o plano muda e para não duplicar horários na Rotina nem nos avisos.

alter table public.routine_blocks
  add column if not exists plan_ref text
  check (plan_ref is null or plan_ref ~ '^[a-z]+(:[a-z_]+)?$');

create index if not exists idx_routine_blocks_user_plan
  on public.routine_blocks (user_id, plan_ref) where plan_ref is not null and archived_at is null;
