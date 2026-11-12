# streak-recovery

Recuperar sequência paga com Folhas e "igualar ao recorde".

- `client/src/components/dashboard/StreakRecoveryPrompt.tsx` e o teste do servidor.

Saíram as rotas `POST /api/workouts/streak/recover` e `/streak/match-record` e o toque no cartão de Streak do Perfil. `shared/streak/recovery.ts` e o cálculo da oferta em `server/src/services/gamification.ts` ainda estão no app: saem na Fase 5, junto com a troca para sequência semanal. As funções SQL `recover_streak_atomic` e `match_streak_record_atomic` continuam no banco, sem uso.
