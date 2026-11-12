# activities-legacy

Telas antigas de Atividades e Rotinas (lista do dia com deslizar para concluir, Notas Rápidas, Meta de Atividade de 100 pontos, executor de rotina), substituídas pela Rotina 1.0 (`/rotina`).

- `client/src/pages/ActivitiesPage.tsx` e `client/src/features/activities/` (TodayTab, RoutinesTab, RoutineRunner, editores, QuickNote, MissionsTab).
- `client/src/components/activities/DailyActivityMetaCard.tsx`, `client/src/components/dashboard/BlocoNotasCard.tsx`.
- Testes do servidor que liam esses arquivos.

Continuam no app por enquanto: rotas `/api/activities`, `/api/routines`, `/api/activity-logs` e o cálculo de Atividades em `/api/day` e nas missões (saem nas fases 5 e 6), e a rota `/users/me/lembrete-xp` das Notas Rápidas (sai na Fase 5).

Dados: as tabelas `activities`, `routines`, `routine_items` e `activity_logs` ficam intactas. Na primeira abertura da Rotina nova, `importLegacyRoutineOnce` (`server/src/services/routine.ts`) copia atividades e rotinas ativas para `routine_blocks` uma única vez por conta (marcado em `routine_imports`).
