-- Correção: a importação única de Atividades antigas usa
-- `on conflict (user_id, legacy_ref)`, que não consegue usar um índice único parcial.
-- Com só o índice parcial a importação falhava (400) e derrubava a Rotina e o painel do Início
-- de contas que tinham atividades antigas. Um índice único completo resolve: NULLs continuam
-- livres para repetir (blocos criados no app não têm legacy_ref).
-- O índice parcial antigo (idx_routine_blocks_user_legacy) fica: é redundante, mas inofensivo.

create unique index if not exists idx_routine_blocks_user_legacy_ref
  on public.routine_blocks (user_id, legacy_ref);
