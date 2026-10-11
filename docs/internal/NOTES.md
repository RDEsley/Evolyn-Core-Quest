# Evolyn — Notas técnicas ativas

Este arquivo contém apenas decisões e riscos que continuam relevantes para manutenção.

## Identidade e nomenclatura

- A identidade pública atual é **Evolyn**.
- A assinatura oficial é **“Plantando a sua evolução.”**
- A área pública de treino usa **Treino** e a rota principal é `/treino`.
- Evitar na interface/documentação atual nomenclaturas antigas como Abdoria, Dorias, Coins, Gems, Construtor, RPG e AFK.
- Identificadores persistidos legados (`abdoria_*`, campos antigos, eventos ou chaves de storage) podem permanecer quando necessários para compatibilidade. Não renomear sem avaliar migração e impacto em usuários existentes.
- Campos de API como `abdoria`, `coins` e `gems` permanecem em alguns contratos administrativos e de loja; a interface deve apresentá-los como **Folhas** e **Folhas douradas**.

## Branding

- Fonte de verdade dos originais: `docs/internal/logos-icons/`.
- Runtime Web: `client/public/brand/` e manifest/metadata correspondentes.
- Alterações de marca devem considerar Web, PWA, Android e iOS.
- `docs/internal/` nunca deve ser uma dependência de runtime.

## Banco de dados

- Tabelas de aplicação são service-only: sem grants para anon/authenticated e com RLS sem policies permissivas. Exceção deliberada: SELECT anon em `health_ping` para keep-alive. Conferir consumidores diretos antes de alterar grants.
- Migrations aplicadas são imutáveis; mudanças de schema devem criar novas migrations.
- Evitar snapshots completos de perfil quando apenas campos específicos mudaram.
- Preferir escritas parciais quando aplicável para reduzir risco de sobrescrever alterações concorrentes.
- Ter cuidado especial com alterações concorrentes em `preferencias`.
- Autosave de áudio (Settings) envia **somente** `som_habilitado` + `sfx_volume` via `mergePreferencias`; persistência coalescida (last-write-wins). Não espalhar `user.preferencias` no client.
- `activity-quick-card*` é estrutura de swipe da Activity. Rotinas usam `routine-card*`; Home “A seguir” usa `next-up-card*`. Não reutilizar classes estruturais de swipe como tokens visuais.
- Dados de rotina e atividades **não** entram em `preferencias`. A fonte é `activities`, `routines`, `activity_logs`.
- Toda ação diária válida (treino, atividade, rotina; hidratação/MyPlant no futuro) passa por `recordValidDailyAction` em `server/src/services/active-day.ts`. O Streak lê `active_days`, não o histórico de treino.
- A Meta de Atividade usa `xp_diario.activity_pontos_hoje` (alvo 100) e libera o Presente Diário; XP de Atividades + Notas Rápidas fica separado em `activity_ganho_hoje`, com teto interno de 500/dia. A RPC valida os dois valores sob lock; não derive Pontos do XP legado.
- Ferramentas internas de QA são exclusivas de admin e idempotentes por execução; não existe resgate público de códigos. Ver `docs/internal/CODES.md`.
- Linhas de atividade em `workout_history` identificam-se pela coluna `atividade IS NOT NULL`. O prefixo `Atividade:` no nome não é mais lido.
- Fuso oficial do Dia Ativo, XP diário e ranking: `America/Sao_Paulo`. Fuso do dispositivo só para entrega de push.

## Validação local

- A suíte cliente pode exceder o `waitFor` de import lazy em `AdminPage.test.tsx` sob alta concorrência no Windows. Reproduzir com `npm test --prefix client -- --maxWorkers=4`, mantendo toda a suíte; essa configuração passou após a falha de timeout com workers padrão. Não alterar checks ou a UI administrativa para encobrir o timeout.

## Plataforma

- Overlays compartilham `acquireBodyScrollLock` (`client/src/lib/body-scroll-lock.ts`); somente o último libera o overflow original. Não guardar/restaurar body overflow individualmente em modais.
- Receita usa `AppSurface coverNavigation`: ocupa o viewport, oculta as barras e mantém o X sticky no único container de rolagem. Outros workspaces conservam a navegação por padrão.
- `fetchJson` respeita o AbortSignal do chamador sem perder seu timeout de 20 s; ambos permanecem ativos até terminar a leitura do JSON. Cancelar leituras obsoletas, sem cancelar gravações já enviadas só por fechar uma tela.
- Banner equipado e contraste das superfícies vêm de `lib/banner-appearance.ts` e tokens em `calendar-week.css`, incluindo a TopNavbar fixa/HUD temporário. Novas skins precisam de classificação no helper; não repetir checks isolados por página.
- `/api/health` retorna 503/degraded quando o probe falha; HTTP 200/ok exige conexão. Dispatcher de reminders registra ID, duração e contadores sem payload pessoal. Ruído Warp do PostgREST não comprova timeout de SQL/HTTP; ver auditoria global de 2026-10-04.
- API JSON usa CSP restrita. SPA tem CSP **report-only**, boot JS/CSS externo e exceção de estilo inline; enforcement depende de validação Web/PWA/Lottie/Three/Capacitor. Não tratar report-only como proteção ativa contra XSS.
- Sessões JWT: `jti` novo por login, logout persiste hash SHA-256 em `auth_token_revocations`, e middleware faz lookup na PK após validar assinatura/expiração. Tokens antigos também são revogáveis. Erro de banco retorna 503; migração deve preceder deploy. Retenção só remove tokens expirados. Logout offline não garante revogação remota.
- Account recovery está bloqueado: forgot-password retorna 503 e não há provider de envio/reset implementado. Exige token de uso único com hash/expiração, resposta não enumerável e invalidação de todas as sessões; não improvisar.
- Fontes de lembretes derivadas compartilham `reminder-sources.ts`: cache em memória por conta, TTL de 60 s, invalidação por domínio e descarte no logout. Não duplicar os quatro fetches no editor/agendador nem persistir esse snapshot no SW.
- Three 0.186.1: a LUT compartilhada pode reter listeners de renderers desmontados. `renderer-texture-scope.ts` captura o uniform público e descarta a textura ao sair do MyPlant; reavaliar ao atualizar Three. Não importar outra cópia de `three/src` para tentar liberar o singleton.
- Evitar `layoutId` global em cards que atravessam remounts de rota: profiling encontrou cadeias `resumeFrom` retidas. Cards de atividade usam layout local; destaques de navegação usam opacity.

- O produto é mobile-first, mas desktop deve continuar responsivo e funcional.
- Mudanças nativas devem considerar Capacitor, Android e iOS quando aplicável.
- A splash nativa (`launchAutoHide: false`) é substituída após dois frames React pelo boot de `AppBootGate` enquanto a hidratação continua; ver Boot / splash.
- Ícones instaláveis vêm de `docs/internal/logos-icons/app-icon.png`, propagados por `scripts/update-brand-assets.ps1` para `client/public/brand/app-icon-*`.
- Adaptive Android usa o `app-icon` full-bleed no foreground; cor de fundo do launcher `#1A8A4A`. Splash Android/iOS continua com o símbolo transparente de `logo-oficial/`.
- Imagem de notificação do SO: `docs/internal/logos-icons/broto-assistente.png` → `client/public/media/notifications/icons/evolyn-{96,192}.png` (mesmo script de brand).

## Atualização do app (PWA)

**Build ≠ Release.** Só uma `version` semântica mais nova gera UI de “nova versão”. Mudança apenas de `build_id` nunca deve mostrar atualização ao usuário.

- **Fonte da release**: `package.json` (root) → campo `version`.
- **Build id**: `scripts/generate-app-version.mjs` usa `VERCEL_GIT_COMMIT_SHA` (ou `GITHUB_SHA` / git HEAD / fallback `local-*`). Roda antes do build do client.
- **Artefatos** (gerados em `dev`/`build` por `scripts/generate-app-version.mjs`; **não versionar**):
  - `client/public/version.json` — publicado e consultado em runtime (`Cache-Control: no-store` no `vercel.json`);
  - `client/src/generated/app-release.ts` — embutido no bundle (`getRunningRelease()`).
  - Stub: `client/src/generated/app-release.stub.ts` + `scripts/ensure-app-release.mjs` para clone limpo / lint.
- **Comparação**: bundle sabe “eu sou version A / build X”; `/version.json` informa latest. UI se `compareSemver(latest.version, running.version) > 0`.
- **Checagens**: pós-boot (`evolyn-booted`), `visibilitychange` → visible, intervalo ~45 min. Sem polling por navegação.
- **Dismiss**: só o X, em memória (sem storage): vale até fechar o app; ao reabrir, o aviso volta. O banner tem um único botão, "Atualizar".
- **Atualizar agora**: `registration.update()` + `SKIP_WAITING` no SW (se waiting) → `controllerchange` → um `reload`. Preserva sessão/localStorage. Não auto-reload em Player/rotina/modais/formulários.
- **Chunk / lazy recovery**: falha conhecida de dynamic import após deploy (build A aberto → chunk de build B 404) → **um** `location.reload` com guard em `sessionStorage` por módulo (`shared/lazy/chunk-recovery.ts` + `lazyWithRecovery`). Segunda falha → `RouteErrorBoundary` (sem loop). **Isto não é banner de versão** e não muda a política Build ≠ Release.
- **SW**: Web Push (`push` / `notificationclick`) intacto; `message` só ativa `skipWaiting` sob pedido do usuário.
- **Sobre**: mostra versão + build curto + “Verificar atualizações”. Mesma release com build diferente → “versão mais recente” (não expor commit ao usuário comum). Offline no check manual → “Não foi possível verificar agora.”
- **Futuro**: `minimum_supported_version` / `update_policy: mandatory` e strategy `store` (Play/App Store) estão modelados; hoje tudo é `optional` + `web_reload`. Não inventar URLs de loja.
- **Nativos (política)**: release `0.x.y` alinhada ao produto; Android `versionName` / iOS `CFBundleShortVersionString` = mesma release; `versionCode` / `CFBundleVersion` só crescem. Sem automação perigosa nesta entrega.
- **Teste local**: alterar temporariamente `version` embutida vs `version.json`, ou subir release nova e reabrir PWA antiga; confirmar que mesmo `0.1.0` com builds diferentes não notifica.

## Tags e GitHub Releases

- Tags históricas `v*` (Abdoria/legado, ex. `v0.2.0` … `v6.3.0`) são **histórico imutável** — não apagar, mover ou reutilizar.
- Releases oficiais Evolyn usam annotated tags **`evolyn-v*`** (ex. `evolyn-v0.2.1`); `package.json` continua com a versão sem prefixo (`0.2.1`).
- Tag/GitHub Release estão vinculadas a **Release**, não a Build. Deploy rotineiro não cria tag.
- Fluxo e SemVer: ver `AGENTS.md` → Versionamento e releases / Higiene Git.

## Alimentação / Nutrição

- Domínio próprio: tabelas `nutrition_profiles`, `foods`, `food_favorites`, `food_logs`, `weight_logs`, `nutrition_recipes`, `nutrition_recipe_items`, `nutrition_recipe_favorites` (não em `preferencias`).
- Fonte de verdade: Express + service_role; macros do log são snapshot no registro; macros de receita são calculados nos itens em leitura (não persistidos na receita).
- Metas: `none` | `manual` | `estimated` (Mifflin–St Jeor conservador). Wellness — não é orientação clínica.
- Rota `/alimentacao` no primary nav; Perfil via avatar TopNavbar.
- Busca usa `name_fold` + `foldText`. Catálogo global enxuto BR; alimentos/receitas do usuário privados.
- Preferências: booleanos `vegetarian` / `vegan` / `lactose_free` + opcional `diet_style`.
- Sem XP por alimento nesta entrega (evitar farm). Hidratação continua no MyPlant.
- Food log / recipe log conta como Dia Ativo (`recordValidDailyAction(..., 'nutrition')`), sem XP.
- Receitas logadas usam `note` com prefixo `recipe:<id>` (quests/achievements leem isso).
- Lembretes de refeição vêm de `nutrition_profiles.preferences.meal_reminders` via `deriveNutritionReminders` (ids `nutrition:meal:*`) — não materializar em `lembretes_personalizados`.
- **Nutrição 2.0**: slots em `preferences.planned_meal_slots` (fallback: lembretes habilitados → café/almoço/lanche/jantar). Progresso diário + claim `nutrition_daily_meal_claims` UNIQUE(user_id, day_key) via RPC `claim_nutrition_meal_reward_atomic` (100 Folhas, fuso SP). Plano recomendado determinístico (`buildRecommendedMealPlan`) com pins/swap em preferences. Import PDF/TXT: parse server-side + revisão obrigatória; sem OCR.
- **Skip de refeição**: tabela `nutrition_daily_meal_states` UNIQUE(user_id, day_key, meal_type), status `skipped`. Não cria food_log nem conta para as 100 Folhas; limpa ao registrar log; suprime só o reminder daquele meal_type no dia atual.
- **Batch de logs** (`POST /logs/batch`): insert atômico multi-row via `FoodLogs.createBatch` (não `Promise.all(create)`). Campo opcional `idempotency_key` (máx. 80) é aceito/ecoado; a garantia principal é o insert único — sem tabela de idempotência nesta entrega.
- **Frequentes / stats**: `GET /foods?mode=frequent&meal_type=` ranqueia por frequência+recência (~90d/200 logs). `GET /stats` inclui `avg_calories`, `avg_protein_g`, `meals_logged`, `meals_planned`, `consistency_pct` via `periodProgress`.
- Pesagem mantém uma medida canônica por `user_id + day_key`; novo registro no mesmo dia atualiza peso e `recorded_at`. A UI aplica o retorno do POST imediatamente antes do refetch.
- Cadência de pesagem vive em `nutrition_profiles.preferences.weight_reminder` (`off|daily|weekly|monthly|custom`) e é derivada por `deriveWeightReminder` no scheduler existente. Registro na janela diária, semanal ou mensal suprime novos avisos dessa janela.
- Catálogo global atual = `evolyn_br_curated`; política e proveniência ficam em `shared/nutrition/provenance.ts` e `docs/internal/NUTRITION_DATA.md`. Importações externas exigem licença comercial compatível e referência por item.
- Foto de alimento / barcode: **adiado**. Fase A = barcode + Open Food Facts; Fase B = candidatos por foto. Não implementar nesta entrega.
- `support_messages`: feedback/bug/sugestão via service_role (`POST /users/me/support`); dual-write com `app_suggestions` quando kind=suggestion. Admin Inbox em `/admin`.

## Autenticação / e-mail

- Auth atual: bcrypt + JWT próprio (não Supabase Auth). Verificação de **posse** de e-mail (ownership) está **adiada** nesta entrega.
- AbstractAPI (ou similar) de deliverability ≠ prova de ownership. Sem migração para Supabase Auth neste PR.

## Atualização / chunks

- **Chunk recovery ≠ version banner**: falha de dynamic import após deploy usa reload único com guard (`shared/lazy/chunk-recovery.ts`). Não confundir com “Nova versão disponível” (só `version` remota mais nova). Ver seção Atualização do app (PWA).

## Missões (quests)

- Conjunto atribuído é persistido em `quest_assignments` (PK `user_id, period_key`; chaves SP: daily `YYYY-MM-DD`, weekly `W…`, monthly `MYYYY-MM`).
- Mudanças de perfil no meio do período **não** regeneram o assignment já criado.
- Claim só aceita ids do assignment; recompensa via RPC atômico `claim_quest_reward` (service_role).
- Progresso de “programada” usa `scheduledActivityCompletedToday` / `scheduledRoutineCompletedToday` no `QuestContext`.
- **Rotina runnable (derivado)**: `resolveRoutineHealth` em `shared/activities/routine-health.ts` compara `routine.items` × Activities ativas (`healthy` | `degraded` | `empty`). Não persiste.
  - Day Guide / NextUp: só rotinas **healthy** (items vivos filtrados).
  - `hasRoutines` / `hasRoutineScheduledToday`: exige ≥1 Activity disponível.
  - Contagem histórica de rotinas concluídas usa items persistidos (não apaga crédito só porque Activity foi arquivada depois).
  - Reminders derivados (`routine-item:`) já ignoram Activity ausente/arquivada.
  - Archive de Activity/rotina é soft; sem hard delete automático de rotinas arquivadas.

## Boot / splash

- Loading padrão: `config/system-loading.ts`, `SYSTEM_LOADING_STYLE = 'evolyn'`. Boot React, rotas lazy e cargas iniciais de páginas usam `PageLoader`; spinners de ações e cargas parciais continuam contextuais. Trocar a constante para `'legacy'` reativa os visuais antigos preservados.
- `PageLoadingProvider` dentro de `AppBootGate` coordena os slots: um único player atravessa boot → chunk → dados sem reiniciar; o slot de boot tem prioridade. Não montar players completos independentes atrás do boot. Loading usa os 30 fps originais (`subframes=false`); demais Lotties mantêm interpolação.
- Arte original: `client/public/assets/loading_evolyn.lottie` (dotLottie v2 compactado). O runtime usa o JSON derivado, sem outro motor/decompressor: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/prepare-loading-animation.ps1` regenera `loading_evolyn.json`. Ao substituir o pacote, atualizar o hash de `SYSTEM_LOADING_ASSET` conforme a saída do script. Esse preparo é manual; o build usa o JSON versionado.
- Player Lottie permanece lazy, com cache compartilhado, reserva estática até o DOM da animação ficar pronto e marca estática em movimento reduzido/falha. Não esperar a animação terminar para liberar conteúdo.
- Loops Lottie e MyPlant pausam fora do viewport, com documento oculto ou ancestral `inert`, retomando no retorno. `observe-inert-ancestors.ts` observa somente o atributo `inert`; `aria-hidden` decorativo não significa invisibilidade. Host de loading movido informa `visibilityRoot` para reobservar ancestrais sem recriar o player.
- MyPlant mantém paleta por IDs de skin e componentes estáticos Ground/Trunk/Canopy memoizados. Atualizações de progresso da rega não refazem geometria; crescimento, qualidade e skin continuam invalidando seus props. Não recriar arrays vazios/paletas por frame.
- `AppBootGate` mantém providers montados sob overlay apenas durante o cold start pendente; conteúdo atrás fica `inert`/`aria-hidden`. Prazo máximo de 8 s; boot não reaparece em navegação/refetch/remount no mesmo documento. Splash Android/iOS é escondida após dois frames React para mostrar o fallback/animação durante a hidratação, e também na conclusão.
- UI antiga: `AppBootScreen` conserva backgrounds em `client/public/media/boot/`, milestones reais `resolveBootProgress`, tema Halloween **24 out–1 nov** (`America/Sao_Paulo`) e tips ≥4.5s. O shell HTML antigo não possui elemento montado; não assumir que ele está exibindo loading/recovery. Sem autoplay de `opening.mp3`.
- **Boot vs notificações**: `main.tsx` monta React sem `await` de `clearDeliveredSystemNotifications` (fire-and-forget pós-mount). A limpeza em si usa soft timeout (~1s) em torno de `getNotifications` / badge — hang ou erro nunca bloqueia mount nem dispara recovery do shell.


## Fonte atual da economia

- **SFX de eventos Evolyn** (`client/public/media/sounds/events/` + `event-assets.ts` / slots em `engine.ts`): somente `frozen-streak-sound.mp3` permanece como áudio original documentado. Level Up, streak, presente, crescimento e rega usam os fallbacks sintetizados do `engine.ts` enquanto os MP3s sem proveniência ficam fora do runtime público. Packs de click/rest/timer e WAVs de notificação são gerados pelo próprio projeto.
- **Fonte de verdade**: `shared/economy/activity-xp.ts`, `server/src/services/economy.ts`, `server/src/services/activities/complete.ts` e `server/src/services/daily-gift.ts`. Banco: `20261001171758_activity_meta_points_xp_separation.sql`, que substitui as regras econômicas anteriores das RPCs; não reaplicar SQL histórico.
- **Pontos da Meta**: `ACTIVITY_META_POINTS_TARGET = 100`, `ACTIVITY_META_POINTS_PER_ACTIVITY = 20`, `QUICK_NOTE_META_POINTS = 5`; persistidos em `xp_diario.activity_pontos_hoje`. Não são XP.
- **XP de Atividades + Notas**: `ACTIVITY_XP_HIGH_REWARD_COUNT = 5`; primeiras cinco atividades distintas do dia concedem `ACTIVITY_XP_FULL_HIGH = 50` ou `ACTIVITY_XP_MINIMUM_HIGH = 25`; seguintes concedem `ACTIVITY_XP_AFTER_HIGH_TIER = 5`. `QUICK_NOTE_XP = 5`; teto interno `ACTIVITY_NOTE_DAILY_XP_CAP = 500`, separado da Meta. Idempotência e recibos históricos permanecem autoritativos.
- Releases grandes lançadas aos usuários devem bumpa a `version` em `package.json` (ex.: `0.3.0`). Commits internos não precisam de bump; clientes usam a version para detectar atualização.
- Persistência no JSON `xp_diario`: `activity_pontos_hoje`, `activity_ganho_hoje`, `workout_awarded_today`, `workout_reward_xp`, `note_rewarded_ids`. `ganho_hoje` continua como total de display do dia.
- **Treino**: primeiro do dia = XP **uniforme aleatório 100–150** (`rollDailyWorkoutXp`, server-only). Persistência: tabela `daily_workout_rewards` (unique user+day) + `xp_diario.workout_reward_xp` / `workout_awarded_today`. Segundo+ = 0. Fora do pool de Atividades + Notas. Flag `first_workout_today` na resposta. Folhas: regra própria `MOEDA_XP_STEP` (1 Folha / 10 XP de progresso total) — não há RNG separado de Folhas.
- **Nota Rápida**: `POST /users/me/lembrete-xp` exige `item_id` + `day_key`; ids em `note_rewarded_ids` impedem farm por toggle. Ganha 5 XP no pool de 500 e 5 Pontos da Meta até 100. Notificação entregue não equivale a conclusão recompensada.
- **Missões / Presente**: fora dos pools (`awardQuestXp` / `awardGiftXp`).
- **Presente Diário**: libera por `activity_pontos_hoje >= 100`, nunca por XP. Tabela `daily_reward_claims`; `GET/POST /api/daily-gift/status|claim`. RNG server-side (55/36/5/2/1/0.9/0.1%); retry idempotente. Secret pool nunca inclui `borda_admin`. Fallbacks: secret vazio → 100 Folhas douradas; mythic titles vazios → 1000 Folhas.
- UI: `DailyActivityMetaCard` (Atividades) + `DailyGiftOverlay`; Home NextUp mostra card opcional se `daily_gift_ready`. `/workouts/stats` e `/day` expõem Pontos/alvo e XP em campos distintos. Cosméticos novos do gift vão em `preferencias.unseen_cosmetic_ids` (badge no Perfil).
- Cosméticos (ondas de raridade): `borda_prata` unobtainable; esmeralda/ametista/imparável → lendária; fogo/lendária → mítica; `titulo_mestre`/`titulo_fenix` → mítico; `titulo_dono_do_jogo` → secreto.

## Caminho da Evolução / Level Rewards

- Trilha: `server/src/data/level-reward-track.ts` (`buildEconomyItems`). UI: `/progresso/niveis` (`LevelPathPage`, `features/level-path/` e `evolution-map.css`; `level-path.css` mantém celebração e entradas externas).
- O mapa apresenta trechos de 10 níveis, com baús uniformes e inventário em modal acessível. Trocar de trecho não altera a recompensa; “Coletar disponíveis” continua global. `canClaim` vem da API, e nuvens/status oculto não expõem itens. O detalhe de um marco coletado é prévia do catálogo, não histórico dos itens sorteados. `focusLevel` abre o trecho correspondente e retorna o foco ao marco.
- Capítulos usam apenas setas; o localizador do nível atual é um botão flutuante em portal no `body`, para não depender do transform das transições de rota. Fica desabilitado e oculto da acessibilidade enquanto um modal está aberto. Home também envia `focusLevel` ao abrir a trilha.
- Níveis ímpares são gratuitos; pares exigem anúncio recompensado. O provedor/SDK e a verificação do vídeo ainda não estão configurados: a API informa `rewardedAdsAvailable: false` e a UI explica a indisponibilidade. Nunca conceder recompensa com timer ou booleano enviado pelo cliente.
- **Mega Plant real**: a cada nível múltiplo de 5 (`isMegaPlantLevel`). O servidor resolve até 5 slots usando o pool ponderado central de `level-reward-track.ts`: 3 slots garantidos, 4º com 55% e 5º com 25%; pesos 58% Folhas, 25% Folhas maiores, 12% Folhas douradas e 5% Frozen Streak. Itens iguais são agregados para o grant, mas cada drop permanece no snapshot/reveal.
- O claim reutiliza a transação `claim_level_rewards`: lock do perfil + PK `(user_id, level, track_version)` + `reward_snapshot`. Retry/concorrência retornam o mesmo pack persistido. Recibos antigos permanecem coletados; `has_level_pass` e `level_pass_legacy_through` não liberam novos resgates da trilha por anúncio.
- Identificador persistido `lane: 'premium'`, versões da trilha e snapshots antigos permanecem por compatibilidade. Na interface, usar “Anúncio”; `lockedByPass`/`hasLevelPass` são aliases legados, e o campo atual é `lockedByAd`.
- **Recompensa fixa garantida**: nível inicial 32 Folhas; níveis comuns partem de 20 e crescem por faixa; marcos 5/10/25/50/final têm reforços próprios. Folhas douradas: final 18, prestige 6, major 5, checkpoint 3; minor concede 1. A trilha por anúncio mantém +1 dourada e ×1.4 Folhas sobre a base gratuita. Pools de presentes/Mega Plant permanecem separados. Alterar esses valores não exige nova `trackVersion`: resgates anteriores preservam seu `reward_snapshot` e não são concedidos novamente.

## Alimentação — emoji de alimentos

- Coluna opcional `foods.emoji` (migration `20260907140100_foods_emoji.sql`). `name` nunca inclui emoji.
- Display: `resolveFoodEmoji` (`shared/nutrition/food-emoji.ts`) — coluna → mapa name_fold → tokens → 🍽️.
- User foods: emoji sugerido no create a partir do nome; busca/ordenação usam `name`/`name_fold` limpos.

## Ranking

- Ranking é **somente global** (XP / Folhas / Streak recorde). Semanal removido da UI e da API de listagem.
- População única: `LEADERBOARD_BASE_FILTER` + excluir admin oculto (`admin_visivel_ranking !== true`) em listagem, `/me`, total e rank (`server/src/services/leaderboard-filter.ts`).
- Admin oculto em `/me`: `rank: null` + `hidden_from_ranking: true` (não inventar `#1 de 1`).
- NPCs/demo seed removidos do produto; `npm run seed` não recria `.npc@abdoria.local`.
- Percentuais de conquistas usam apenas perfis reais (`is_guest=false`, `is_demo_npc=false`, onboarded).

## Notificações

- **Inbox (sino)**: tabela `notifications` + API `/api/notifications` — eventos do app.
- **Capacidade central**: `NotificationPermissionContext` (permission + opt-out + refresh no foreground). Gate de lembretes via `useEnsureReminderPermission` — não marcar reminder ativo sem `granted`.
- **Onboarding**: etapa opcional pós-termos; “Agora não” seta skip de sessão/local para não reabrir o prompt da Home em seguida.
- **Avisos locais** (`client/src/lib/local-notifications.ts`): calculados no client a partir do dashboard; não são push.
- **Lembretes personalizados** (`preferencias.lembretes_personalizados`):
  - **Android/iOS**: Capacitor Local Notifications (`notification-scheduler.ts`).
  - **Web/PWA**: Web Push + Service Worker (`client/public/sw.js`) com dispatcher server (`/api/cron/reminder-push`) acionado por **Supabase `pg_cron` + `pg_net`** (segredos no Vault: `evolyn_cron_secret`, `evolyn_reminder_cron_url`).
- Lembrete único só é desativado após confirmação de entrega; passar do horário não significa entrega. Confirmação local confere a ocorrência original para não desativar um lembrete rearmado. No nativo, alarme pendente e inalterado permanece mesmo depois do horário previsto.
- Falhas/carregamento das fontes derivadas não bloqueiam lembretes personalizados; sincronização parcial preserva os alarmes derivados cuja fonte ainda não foi carregada. Sem assinatura Web Push, o fallback local verifica vencimentos a cada 15 s enquanto a página está visível.
- Dispatcher Web usa snapshot por conta e confirma todas as assinaturas elegíveis antes de desativar um lembrete único. Recibos permitem retry sem duplicar entrega já aceita.
- Recorrência por intervalo é ancorada no início da janela diária, com fim exclusivo; não conta a partir do momento de salvar. Web Push usa urgência alta e TTL de 15 min; `renotify` mantém alerta em cada ocorrência mesmo com a notificação anterior visível.
- Android agenda com `allowWhileIdle`, guardado também em `extra` porque `getPending` omite o campo. Capacitor Local Notifications 8.3.1 perde essa flag ao rearmar regras de calendário: `scripts/patch-local-notifications.mjs` corrige na instalação/`cap:sync`, de forma idempotente e vinculada à versão. Revisar/remover o patch ao atualizar o plugin; não editar `node_modules` manualmente.
- Confirmação do dispatcher usa `acknowledge_personal_reminder_delivery`, RPC exclusiva do serviço com lock do perfil e guarda da ocorrência original. Altera só o lembrete entregue dentro das preferências atuais; não reescrever `preferencias` a partir de snapshot do worker. Migration `20261001222528_acknowledge_personal_reminder_delivery.sql` aplicada ao projeto Evolyn.
- Confirmação nativa/fallback passa por `POST /users/me/lembretes/confirmar-entrega`, autenticado e ligado à mesma RPC. A fila de preferências preserva a ordem e ajusta arrays capturados antes da confirmação sem reativar a ocorrência entregue. Rearm explícito preserva seu novo `updatedAt`/horário.
- Se a confirmação falhar/offline, guardar somente ID e horário por conta, com retry ao voltar ao foreground/foco ou recuperar a conexão. Remoção/rearm descarta a confirmação antiga; não repetir a notificação para tentar confirmar.
- `pg_net` usa timeout explícito de 30 s, compatível com o dispatcher Vercel (`maxDuration: 30`); migration `20261001221745_reminder_push_http_timeout.sql` aplicada ao projeto Evolyn. Jobs de SQL bem-sucedidos não comprovam entrega: conferir também status/timeout HTTP.
- `notificacoes_opt_out` desliga entrega OS-level; lembretes continuam salvos.
- Som de notificação nativo voltou: campo `sound` em lembretes (default `app_default`). Canais Android versionados por som (`evolyn_reminder_*_v1`); WAVs gerados do catálogo SFX. Cor/ícone do lembrete são só organização in-app; large icon do SO é o Broto Assistente.
- `quest_claims.user_id` aponta para `profiles(id)` (não `auth.users`). Claim usa RPC `claim_quest_slot` + `rewarded_at` para ser recuperável.
- Web Push exige `VAPID_*`, `VITE_VAPID_PUBLIC_KEY`, `CRON_SECRET` (Vercel) e migration `20260902183000_push_hardening_and_supabase_cron.sql`.
- Frozen Streak consumido no backend gera `streak_freeze_notice` / `streak_frozen_event` em `/stats` e celebração na Home — **não** cria mais item `streak_frozen` na Caixa de Entrada. A celebração usa `preserved_streak` (sequência protegida). Frozen nunca incrementa sozinho; ação válida posterior é que faz 10 → 11.
- Operações de diagnóstico não passam pelo resgate público de códigos. O endpoint aceita somente o catálogo versionado de presentes; desbloqueio completo permanece restrito a fluxos com verificação explícita de `role === 'admin'` no servidor.

## Missões

- Seleção determinística em `shared/quests/catalog.ts` (`selectQuestsForUser`): 3 daily / 2 weekly / **2 monthly** por `userId + periodKey` (fuso SP). Sem LLM.
- Com setup de Alimentação: exatamente 1 mensal `nutrition` + 1 não-nutrition. Sem setup: 2 não-nutrition.
- Orçamento XP mensal total = `2 × QUEST_MONTHLY_XP_BUDGET` (80 → 160 XP/mês no pool de missões).
- Period keys: diário `YYYY-MM-DD`, semanal `WYYYY-MM-DD` (segunda SP), mensal `MYYYY-MM`. Sem migration — `quest_claims` já chaveia por `quest_id + period_key`.
- Elegibilidade por contexto (rotinas, treino do dia, categorias, dias restantes no mês, etc.). XP via `awardQuestXp` fora do teto diário de atividades; budgets ~30/60/80 por missão.
- UI filtros: **Diárias / Semanais / Mensais**; painéis internos podem dizer Hoje / Esta semana / Este mês.
- Home: `featured_quest` no DaySnapshot + `HomeQuestTeaser` (sem fetch próprio / sem layout shift).
- Aba Atividades: Missões (alias `?tab=insights`). Insights de consistência ficam secundários em “Seu ritmo”.

## Home / Guia do dia

- `GET /api/day.next_up` é o Guia determinístico (`shared/activities/day-guide.ts`): uma ação principal + no máximo uma secundária. Não é mais a ordem fixa treino → atividade → rotina.
- Conclusão de item de rotina isola por `routine_id` no `activity_log`. A mesma Activity em duas rotinas não se completa cruzada. Activity avulsa não marca item de rotina.
- `routine_items.scheduled_time` / `reminder_enabled` são opcionais (migration `20260903180000_routine_items_schedule.sql`). Agenda da rotina continua em `routines.schedule`.
- WeekStrip da Home = últimos 7 dias. Retrospectiva `week_retro` = semana civil Seg–Dom em `America/Sao_Paulo`. Tempo de treino da Home (`segundos_semana`) também é semana civil.
- Momentum `current_period` usa `getHourSaoPaulo()`, nunca `Date#getHours()` do processo Vercel.

## Plano de treino e organização

- `ab_training_profile_v2.training_days` alimenta o Guia do Dia e o lembrete derivado `system:training:*`; o Treino nunca é materializado como Activity recompensável. `/api/workouts/complete` continua sendo a única conclusão econômica do treino físico.
- `training_reminder` vive no JSON versionado do perfil de treino. Native e Web Push usam o mesmo `deriveTrainingReminder`, portanto mudanças de dias/horário substituem a agenda derivada em vez de acumular cópias persistidas.
- Sugestões de rotina são determinísticas e client-side a partir de Activities ativas. Elas geram somente um preview editável; a persistência exige confirmação e o servidor rejeita itens ausentes/arquivados.
- Remover Activity/rotina continua sendo soft-delete. A UX comum oferece `Desfazer` imediatamente, mas não mantém uma central permanente de rotinas arquivadas.

## Segurança

- Nenhum diretório versionado é realmente privado.
- Credenciais e dados reais devem permanecer fora do Git.
- `.env.example` deve conter apenas placeholders.

## Autenticação

- Sessão autenticada persiste em `localStorage` (`abdoria_token`) até **Sair da conta**. Não existe mais checkbox "Lembrar de mim".
- O último email fica em `abdoria_saved_email` neste aparelho e sobrevive ao logout.
- Cadastro retorna `AuthResponse`; o cliente autentica na hora e segue para o onboarding.
- Entrada sem sessão: `/welcome`. Rotas protegidas (exceto `/`) redirecionam para `/login` com `state.from`.
- Conta visitante foi removida da API (`POST /auth/guest`) e da UI. `is_guest` permanece no banco para linhas antigas e filtros de ranking.
- Animação da Welcome é local (`evolyn:welcome-animation-seen`); não vai para o perfil.
- Verificação de ownership de e-mail: adiada (ver seção Autenticação / e-mail acima).

## Level Progression 2.0

- A curva de Level permanece **v1**: `xpStepForLevel` e `xpRequiredForNextLevel` não foram rebalanceadas.
- `MAX_ACCOUNT_LEVEL = 250`; o Level visual é limitado, mas `gamificacao.nivel_xp` continua sendo XP vitalício e pode crescer acima do piso do nível 250.
- Todo Level de 1 a 250 possui reward fixa, sem XP como reward, resolvida exclusivamente no servidor pelo track imutável `LEVEL_REWARD_TRACK_VERSION = 1`.
- O Caminho de Evolução revela apenas os próximos 10 rewards; detalhes além dessa fronteira não são enviados pela API.
- Claims individuais e em lote são server-authoritative, atômicos e idempotentes por `(user_id, level, track_version)`.
- Contas existentes recebem rewards retroativas: todos os níveis já alcançados começam como claimable e podem ser coletados em uma única operação.
- Frozen Streak respeita o cap do inventário e converte o excedente em Folhas; cosmético já possuído também recebe fallback explícito.
- Celebrações de Level usam tiers progressivos e uma única animação para saltos de múltiplos níveis, adotando o maior checkpoint cruzado.
- Caminho da Evolução: níveis ímpares gratuitos / pares por anúncio; regras atuais e compatibilidade dos campos antigos na seção “Caminho da Evolução / Level Rewards”.

## Treinos Abdominais 2.0

- Treino é um programa abdominal bodyweight, não um catálogo geral de calistenia. A curadoria e o manifesto de mídia ficam em `docs/internal/TRAINING_CATALOG_2.md`.
- `superior` / `inferior` permanecem como campos legados de **ênfase**. A recomendação usa a taxonomia não persistida `flexao`, `lower_emphasis`, `obliquos`, `estabilizacao`, `dynamic_core` de `shared/abdominal-training-catalog.ts`.
- Intensidade do Plano de Core determina dificuldade física; o Level global da conta nunca define capacidade corporal.
- O equilíbrio semanal é derivado dos slugs concluídos na taxonomia 2.0; movimentos full-body históricos são ignorados nesse gráfico.
- Slugs aposentados permanecem legíveis em históricos, mas ficam inativos no catálogo, nos presets e nas recomendações.
- Os presets 2.0 são sete famílias A–G em três níveis. Presets antigos ficam arquivados (`recomendado=false`) para preservar referências.
- A fonte de verdade das demonstrações é `shared/exercise-media.json`; paths não devem ser inferidos pelo slug. O pipeline e o inventário ficam em `docs/internal/EXERCISE_MEDIA.md`.
- Os 27 exercícios ativos têm mídia pronta: 20 GIFs, 4 PNGs de holds (plank, side-plank, hollow-hold, v-hold) e 3 demonstrações procedurais (heel-touches, plank-jacks, reverse-crunch-hip-lift). Jackknife foi aposentado sem alterar os snapshots históricos; V-Ups permanece como a progressão equivalente.
- Listas renderizam previews estáticos e o Player anima somente o exercício atual. `prefers-reduced-motion` congela a demonstração sem remover instruções textuais.
- Holds isométricos com PNG são pose estática de primeira classe (sem Pausar e sem animação CSS). Preload via `Image()` ocorre para arquivos reais; procedural nunca busca `.svg` inexistente.

## Player de Treino

- Geometria da sessão e pausa é definida em `styles/player.css`; não reintroduzir overrides de altura em `product-polish.css`. Dock reserva as ações; demonstração e contador ocupam o espaço restante de `100dvh`, com colunas em telas curtas/landscape e áreas de toque de pelo menos 44 px.
- `/player` fica fora de `AppLayout` e bloqueia scroll do documento somente enquanto montado. Conclusão mantém resumo e ações visíveis; avaliação opcional abre modal próprio, com salvamento imediato. Listas/guia e modais extensos podem ter rolagem própria para preservar acessibilidade.
- Mini player e playlist compartilham o controlador `useTrainingMusic`. Troca manual, pausa, mute, ocultação e desmontagem invalidam avanços/crossfades pendentes; uma promessa antiga de `play()` não pode retomar nem trocar a faixa selecionada. O deck inativo deve parar ao cancelar transições.
- Preferências de saída do treino são patches de som/contagem, sem enviar snapshot completo de `preferencias`.

## MyPlant — contratos de gameplay

- A progressão canônica permanece em `growth_day=0–30`; dias sem hidratação pausam, mas nunca matam ou fazem a planta regredir. Os antigos corpos/Face Rig SVG foram substituídos pela cena procedural 3D descrita em MyPlant V6 abaixo.
- A renderização não altera os contratos de hidratação, economia ou recompensas; seed, growth e ações do usuário seguem as regras persistidas e server-authoritative.
- Rega é server-authoritative: a dose é um dos volumes de copo permitidos e configurados (150/200/250/300/350/500 ml), threshold diário de 80%, máximo de um avanço por dia civil de São Paulo e idempotência persistida.
- A planta equipada gera Folhas linearmente pela taxa da espécie (100–400/dia); o chão guarda até 100 unidades. Claims usam a economia existente, lock transacional e recibo idempotente; não existe carteira pública paralela.
- Tabelas MyPlant têm RLS com acesso direto revogado para clientes. Inicialização lazy, progresso, rega e claim passam por RPCs service-role.
- A música é um canal local da página, servido por assets estáticos, com mute em `localStorage`, master global prioritário, volume baixo e dois players para transição. Detalhes em `docs/internal/MYPLANT.md`.

## Consolidação, Calendar e Nutrição

- Google Agenda exige `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI` e `GOOGLE_TOKEN_ENCRYPTION_KEY` (base64 de exatamente 32 bytes), todas server-only. Os scopes são `calendar.calendarlist.readonly` e `calendar.events.owned`, além de `openid/email`; o scope permite eventos em agendas próprias, enquanto a regra que restringe alterações aos eventos Evolyn é garantida pelos mappings e metadados do backend. Refresh tokens são cifrados com AES-256-GCM e nunca entram no bundle/localStorage; `state` é de uso único e expira em 10 minutos.
- Conectar não exporta conteúdo automaticamente. O usuário escolhe Atividades, Rotinas, Treino e/ou Lembretes; auto-sync é opt-in e, ao abrir Integrações, respeita cooldown server-side de 15 minutos.
- Eventos Evolyn usam IDs determinísticos versionados por geração e mapping persistido para retry idempotente. Se um ID virar tombstone após remoção remota ou toggle off/on, a geração seguinte recria o evento sem duplicar. Eventos externos viram apenas sugestões convertíveis, cuja conversão em atividade, rotina ou lembrete é transacional e idempotente; existir ou concluir algo no Google nunca concede XP ou Streak.
- Sync importa incrementalmente com `nextSyncToken`, preserva recorrência e múltiplos horários, trata cancelamentos e reinicia após `410`. Trocar a agenda remove os eventos Evolyn da anterior antes de recriá-los; sugestões dispensadas/convertidas não reaparecem no próximo sync.
- Desconexão revoga no Google quando possível e limpa tokens/mappings/imports localmente em uma única RPC. A exclusão da conta passa pelo mesmo fluxo antes do cascade do perfil.
- A conexão persiste o `sub` estável da conta Google. Reautorizar a mesma conta preserva agenda, preferências e mappings; trocar de conta limpa agenda, token incremental, imports e mappings locais sem tentar excluir eventos da conta anterior usando a nova credencial.
- `reauthorization_required` pausa sync manual/automático e bloqueia mudanças de agenda/preferências, mas não apaga `sync_enabled`; ao reconectar a mesma conta, o auto-sync volta conforme a preferência anterior.
- Erros 403 de quota, rate limit ou organizador não invalidam a conexão. Somente evidência de autenticação inválida exige reconexão; falhas transitórias usam retry curto com backoff e jitter.
- A aba Alimentação Hoje prioriza registro rápido, repetição da refeição anterior e feedback otimista com rollback. Os 7 itens adicionados na expansão rastreiam USDA FoodData Central e licença CC0/domínio público; os 55 alimentos históricos ainda não possuem proveniência retroativa declarada. Receitas têm macros derivados dos ingredientes persistidos.
- Auth público possui rate limit distribuído por endereço e endereço+identidade, senha mínima uniforme de 8 caracteres, body limit, CORS explícito e headers defensivos. Forgot-password permanece indisponível com resposta não enumerável; a sessão Bearer mantém compatibilidade Web/Capacitor e agora verifica revogação por token.

## Hardening de atomicidade e privacidade

- Escritas econômicas sensíveis (Presente Diário, primeira recompensa de treino e conclusão de Atividade) são resolvidas por RPCs privadas, com lock do perfil, marcadores persistidos e retry idempotente. O cliente nunca define quantias ou cosméticos arbitrários.
- Criação/edição de receitas e substituição dos itens ocorrem na mesma transação. Alimentos e receitas privadas são sempre limitados ao dono; conteúdo global arquivado também não pode ser favoritado ou reutilizado em logs.
- Rotinas degradadas não entram no Guia do dia, em missões ou lembretes até que todos os itens estejam novamente disponíveis.
- A Caixa de Entrada sincroniza o contador entre seus consumidores. Avisos locais distinguem “visto” de “dispensado”: abrir a caixa zera o badge sem apagar avisos ainda relevantes.
- `record_valid_daily_action_with_status` é a porta autoritativa para distinguir um novo Dia Ativo de uma fonte adicional no mesmo dia. Somente `created_day=true` pode gerar celebração de streak.
- A decisão, o consumo e o recibo visual do Frozen Streak acontecem juntos em `apply_streak_freeze_protection_atomic`, sob lock do perfil. Uma ponte sem itens suficientes não é aplicada parcialmente.
- Compras de áudio, resgates públicos e recuperações pagas de streak são serializados no banco. Respostas de débito expõem `balanceAfter` para feedback de carteira sem adivinhar saldo no cliente.
- Preços dos sons e recompensas dos códigos públicos são validados contra a RPC SQL por teste de paridade. Como a migration publicada é imutável, qualquer mudança futura nesses catálogos exige uma migration/RPC nova junto da alteração TypeScript.
- Retry de conclusão de Activity usa o `completed_at` e o `day_key` do log persistido para reconciliar Dia Ativo, bônus de rotina e Presente Diário. Um retorno `duplicate` significa retomar efeitos derivados idempotentes, não encerrar o fluxo.
## MyPlant V6 — economia de boosts

- A geração passiva, o boost da Abelha e a oportunidade/claim da Borboleta são resolvidos pelo servidor em `plant_boost_state` e RPCs atômicas. O cliente só deriva o contador a partir de `boost_until`.
- A primeira ativação diária da Abelha concede 2× por 15 minutos. Anúncios preparados para 3× por 5 minutos, no máximo 3/dia, ficam indisponíveis até existir um provedor/verificador real; nenhum booleano do cliente concede recompensa.
- O multiplicador de cada ativação é persistido em `boost_multiplier`; ativações anteriores preservam 3×. Chance dourada permanece 1%, sem bônus de boost. Folhas pendentes comuns/douradas são individualizadas em `plant_pending_leaves` e creditadas pela RPC econômica existente.
- A Borboleta mantém janela de aproximadamente 15 horas e chance de 10% por oportunidade, sem limite diário artificial; o claim server-side adiciona 5 minutos e é idempotente entre abas.
- Saldo passivo existente antes da migration V6 permanece comum; não há reroll retroativo. Claims preservam as chaves de idempotência.

- Jardim Evolyn usa uma cena WebGL 3D lazy-loaded (Three.js + React Three Fiber) com árvore procedural determinística por planta/dia, terreno blocky, paletas Default/Summer e qualidade reduzida em telas móveis. WebGL indisponível ou perdido exibe fallback DOM; movimento contínuo pausa em aba oculta e respeita `prefers-reduced-motion`.
- Grama e flores são geradas sobre os blocos reais de `ground-generator.ts`, considerando altura e footprint; não gerar coordenadas livres fora da ilha. O taper de cada trecho do tronco deve coincidir com o raio inicial do seguinte. Bounds das instâncias são recalculados ao atualizar a geometria.
- Rastelo usa a mesma arte `RakeIcon` no cursor e no botão. A cabeça fica próxima de `(43,43)` no viewBox 64×64; o offset do cursor deve acompanhar esse ponto para os dentes coincidirem com a colisão da coleta em pixels CSS.
- O renderer 3D é visual. A idade usa segundos de equipamento (`active_seconds_total` + intervalo de `active_since`); árvores guardadas pausam a idade. `resolvePlantAgeDays` é somente fallback para snapshots antigos. `growth_day` continua sendo progressão de cuidado de 0 a 30.
- Status de produção lê `plant_species.passive_leaves_per_day` junto da planta equipada no backend. A taxa representa folhas geradas no chão, não o crédito na carteira por coleta; Boost multiplica a taxa e o teto pausa a geração. Metadados ausentes em snapshots antigos não devem ganhar taxa fictícia.
- Vida decorativa acompanha o horário: vagalumes somente à noite, abelha e pássaros nos demais horários. A Borboleta coletável continua disponível conforme o servidor. Halos de folhas douradas compartilham os IDs selecionados pelo rastelo e respeitam movimento reduzido.
- Feedback de rega é único em `enqueueFloatingFeedback`, com ID criado fora do updater React. O valor não usa `text-shadow`: sombra sólida deslocada reproduz os números e parece duplicação, mesmo com um único elemento no DOM. A regra visual atual pertence a `myplant-world.css`.
- Folhas passivas usam instâncias 3D e o rastelo existente; cada unidade persistida tem tom comum/dourado e concede uma unidade da respectiva moeda ao colher. O share captura a cena WebGL atual sob demanda, sem `preserveDrawingBuffer` contínuo ou segundo Canvas.
- Catálogo de espécies/cosméticos: `shared/myplant-catalog.ts` descreve os visuais; preços, posse, RNG e tracks são autoridade SQL. Sete espécies, 22 visuais novos, quatro slots (casca, terreno, folhas, tema); Halloween disponível o ano inteiro.
- Trilha fixa de 30 dias mantém claims atômicos/idempotentes. Marcos 10/20/30 liberam apenas presente; seu conteúdo é concedido ao abrir o presente, sem crédito adicional de Folhas/Folhas douradas no resgate do marco.
- Coleção e personalização exibem somente itens reais; nome e lembretes de cuidado são persistidos server-side.
- Bônus novos da coleção reservam o item na criação do presente e mantêm preço/compensação no payload. Item adquirido antes da abertura converte em 25% do preço salvo. Coleção completa usa compensação do catálogo; dia 30 sem espécie elegível concede 1.000 Folhas. Os fallbacks do pool principal antigo permanecem separados.

## Coleção MyPlant — compatibilidade e rollout

- Migration: `20261005173736_myplant_species_collection.sql`. `plant_collection_config.enabled` inicia **false**; ativar somente após publicação compatível de API + cliente e validação autenticada. Desativar a flag bloqueia novas compras/trocas/rolls, mas mantém itens, progresso e presentes existentes acessíveis.
- Uma instância por usuário/espécie e exatamente uma equipada. Não existe replantio para repetir a jornada; compras e gifts chegam inativos, com idade e cuidado zero.
- `plant_account_care_days` é o registro diário da conta. Primeira rega vincula árvore/meta; abaixo de 80% bloqueia troca, depois permite troca. Água restante continua na árvore vinculada; meta alterada vale no dia seguinte. Árvore adulta conclui cuidado sem criar dia 31. Missões/lembretes usam o registro global.
- Escritas ativas enviam `plant_id` + `active_revision`; a RPC rejeita seleção obsoleta. Retries consultam recibos antes da revisão. Cliente legado só escreve enquanto a revisão permanece zero. Jornada de árvore guardada pode ser resgatada com ownership explícito.
- Materializar renda da árvore anterior antes de trocar; reiniciar checkpoint da nova sem gerar renda retroativa do período guardado. Boost e quotas pertencem à conta e acompanham a troca.
- Broto existente mantém track 1; novas espécies usam track 2, congelada por espécie/versão/dia. Marcos 10/20/30 concedem presente, com bônus independente da coleção; XP, pity e pools principais existentes permanecem separados.
- Presentes usam seis slots aleatórios persistidos por árvore; excesso fica no Inventário. Ao abrir, o mais antigo sem slot ocupa a vaga. Não rerollar gifts antigos nem suas posições em cada render.
- Coleção usa SVG estático e um Canvas apenas no jardim. `prefers-reduced-motion`, documento oculto, viewport e `inert` pausam a animação de recompensas. Áudios, imagens e animações originais não foram substituídos.
- PostgreSQL local via PGlite exercita transações reais com funções existentes de economia/pity; não substitui teste concorrente com conexões reais ou validação física Android/iOS.

## Doação

- Doação voluntária por Pix estático em `SupportModal` (Configurações → Apoiar o Evolyn); código gerado no cliente por `lib/pix.ts` com a configuração de `lib/donation.ts`. Nada vai ao servidor: o app não sabe se alguém doou, então não existe contador nem mural de doadores.
- Doação nunca concede XP, Folhas, itens ou funções (Termos, cláusula 9). Não criar recompensa por doar.
- Convite de doação (`DonationInvite`, montado no `AppLayout`): cartão dispensável no fim do Início a partir da 3ª abertura e janela em duas etapas que abre sozinha uma única vez, a partir da 5ª. Contagem e escolhas ficam só em `localStorage` (`lib/donation-invite.ts`). Não abre por cima de tutorial ou celebração e não aparece no build nativo.
- Antes de publicar em lojas nativas, ocultar a doação no build nativo: Apple e Google restringem pagamentos fora do sistema de cobrança das lojas.
