# level-path

Caminho da Evolução: trilha de recompensas por nível (mapa em capítulos, baús, Mega Plant, trilha por anúncio).

- `client/src/pages/LevelPathPage.tsx`, `client/src/features/level-path/`, `HomeCaminhoSection`, `lib/api/level-rewards.ts`, estilos `level-path.css` e `evolution-map.css`, imagem `media/level-path/`.
- `server/src/routes/level-rewards.ts`, `services/level-rewards.ts`, `data/level-reward-track.ts` e testes.
- `shared/progression/level-reward-types.ts`, `level-path-gifts.ts`.

O que mudou no app: a rota `/api/level-rewards` saiu, `/progresso/niveis` redireciona para o Perfil e `/workouts/stats` não envia mais `unclaimed_level_rewards`. Cosméticos com desbloqueio `level_track` agora destravam sozinhos ao atingir o nível (`isAutoUnlockEligible` em `server/src/services/shop.ts`). `resolveLevelCheckpointTier` foi copiado para `shared/progression/level-celebration.ts`, que continua em uso na comemoração de nível.

Banco intacto: tabela `level_reward_claims` e função `claim_level_rewards` permanecem com os recibos de quem já coletou.
