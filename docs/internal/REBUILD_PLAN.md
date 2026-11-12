# Evolyn 1.0 — plano da reconstrução

Plano aprovado pelo mantenedor em 2026-11-11. A obra acontece na branch `rebuild/evolyn-1.0`; a `main` só recebe correções até o lançamento.

## Andamento

Marque a fase somente quando lint, testes e build estiverem verdes e o `DEVLOG.md` tiver a entrada da fase.

- [x] Fase 0 — Preparação
- [ ] Fase 1 — Base visual: tokens, kit, Broto, loading e casca prontos. Falta o mantenedor escolher a paleta (`/design-lab`; padrão provisório: Crepúsculo) e retirar as skins de banner das telas de Perfil/Início (junto com as fases 6 e 8)
- [ ] Fase 2 — Base offline: cache de leituras, sessão sem rede, faixa offline e precache do app prontos. A fila de alterações entra com a Rotina (Fase 4)
- [x] Fase 3 — Limpeza para o trash (o cálculo de recuperação em `gamification.ts` e o motor de pacotes de som saem nas fases 5 e 6)
- [x] Fase 4 — Rotina e Avisos. Pendentes: "Feito" no PWA sem abrir o app (hoje abre `/rotina` e conclui), exportar blocos para o Google Agenda, arrastar no Quadro, conferir avisos em aparelho Android/iOS real
- [x] Fase 5 — Economia e progressão. Pendentes: telas da colheita, metas e missões (Fase 6), conversão Frozen→Folga e reembolso de banners/sons no lançamento, reprecificação da loja, conquistas por semana, metas do dia anterior (48 h) ainda não são calculadas
- [~] Fase 6 — Início e camada divertida: painel novo, modo foco do bloco e som único prontos e conferidos. Falta: selo da semana (bronze/prata/ouro)
- [x] Fase 7 — Treino e Player: Player sem rolagem nas 5 resoluções, aba Hoje com "Treino de hoje", vitória nova. Não feito: extrair a lógica do Player para `useWorkoutSession` e quebrar `TrainingPage.tsx` em `features/training/` (só o cartão principal saiu); conclusão do treino ainda não passa pela fila offline
- [x] Fase 8 — Perfil, Amigos e Configurações: abas Resumo/Amigos/Conquistas, amigos com busca por #tag e pedidos, Configurações nos tokens com "Como funciona" e Sobre sem Build, tutorial novo. QR do convite, "Incentivar 👏" e conquistas por semana feitos depois. Pendente: ranking semanal próprio entre amigos (hoje ordena por semanas seguidas)
- [x] Fase 9 — Alimentação, entrada e administração: Alimentação, folhas/janelas, boas-vindas/login e onboarding com "Monte sua rotina" no tema. Registro de refeição offline e `/admin` com Códigos feitos depois. Pendente: lembrete de peso conferido em aparelho
- [~] Fase 10 — Lançamento: conquistas por semana, Folga à venda, loja reprecificada, /admin com Códigos, conversões preparadas (não aplicadas), textos legais, marca/manifest/cap:sync e docs prontos. Falta (com o mantenedor): reparar o histórico de migrations do Supabase, aplicar 20261113090000 e 20261113091000, rodar `evolyn_apply_launch_conversions_all()`, decidir a versão (1.0.0 é MAJOR), merge na main, tag e release; revisão de acessibilidade em aparelho

## Contexto

O Evolyn hoje é um app de treino abdominal com atividades, MyPlant, alimentação e gamificação espalhada. O objetivo é transformá-lo em um **assistente de rotina**: a pessoa entra, monta a semana (blocos por dia e horário) e o app avisa na hora certa; Treino e Alimentação continuam como áreas extras. Junto vêm: funcionamento offline, tema único e colorido, Início como painel do app inteiro, Perfil no menu com amigos, sequência semanal, economia nova, Treino e Player refeitos, e a retirada de MyPlant, caminho de nível, notas rápidas, recuperar sequência, skins de fundo, pacotes de som e códigos de teste — tudo **movido para `trash/`, nada apagado**.

O que encontrei no código e que molda o plano:

- **Offline hoje é impossível** por três motivos: `client/public/sw.js` só trata push (não guarda o app); `AuthContext.refreshUser` desloga em qualquer erro de rede; nenhuma tela guarda dados localmente.
- **Aviso "na hora exata" não está garantido no Android**: `android/app/src/main/AndroidManifest.xml` não declara alarme exato, então no Android 12+ o aviso pode atrasar minutos.
- **O banco não aceita sincronizar o que foi feito ontem**: `complete_activity_atomic` só aceita a data de hoje e `evolyn_apply_economy_delta` zera os contadores do dia se receber outra data.
- **As Folhas ficariam sem uso**: banners, pacotes de som e MyPlant são quase tudo o que se compra hoje.
- **Muita coisa já existe e será reaproveitada**: lembretes derivados, amigos por "seguir", missões persistidas, presentes sorteados no servidor, efeitos (orbs de XP, voo de folhas) e o motor de som sintetizado.

## Decisões que tomei (vete o que não concordar)

| Tema | Decisão | Motivo |
| --- | --- | --- |
| Entrega | Branch única `rebuild/evolyn-1.0`, testada no preview do Vercel; `main` só recebe correções; lançamento de uma vez | Tema novo pela metade em produção ficaria pior que o atual |
| Versão | Sugiro `1.0.0`. MAJOR é decisão sua (AGENTS.md); sem ela, sai como `0.9.0` | — |
| Banco | Só migrations aditivas até o lançamento (tabelas e funções novas; nada alterado ou apagado). Conversões de dados rodam no lançamento, idempotentes | Produção segue funcionando durante a obra |
| Offline | TanStack Query com cache em IndexedDB + fila de alterações; service worker com precache | Solução conhecida e testada, em vez de motor de sincronização próprio |
| Bloco da rotina | Dois tipos: **Tarefa** (marca ✓, rende XP) e **Só aviso** (notifica, não entra no progresso) | "Trabalhar 9h" ou "Acabou o trabalho" não são coisas de marcar todo dia |
| Sequência semanal | Semana (seg–dom) conta quando tem ≥ N dias ativos. N = 3 por padrão, ajustável de 1 a 7 | Simples e vale para rotina, treino e alimentação |
| Folga | Frozen Streak vira "Folga": protege 1 semana não cumprida, estoque máximo 2 | Mantém uma proteção e um uso para Folhas |
| Missões | Contagem e recompensa automáticas, com animação; ficam no Início | Você pediu automático; elas cobrem o app inteiro |
| Abas da Rotina | Agenda · Semana · Quadro · Avisos | Avisos é o que você mais usa: fica a um toque |
| Amigos | Mantém a base de "seguir" (tabela `follows`), com cara de pedido de amizade | Sem migração de dados |
| Nível | Curva igual até o 50; acima, 7.500 XP por nível; máximo 100 (hoje 250, inalcançável) | Fim de jogo alcançável; ninguém perde nível |
| Folhas | Fim da conversão automática XP→Folhas; renda = colheita diária + missões + presentes | Uma fonte principal, como você descreveu |
| Toques de aviso | Escolha de toque por aviso continua, todos liberados. Só o pacote de sons do app deixa de existir | Os toques já estão empacotados no Android/iOS |
| Itens removidos | Reembolso automático em Folhas de banners e pacotes de som comprados | Justo com quem gastou |
| Hidratação | Sai com o MyPlant; entra um modelo pronto de aviso "Beber água" | Você já usa avisos por intervalo |
| Tema | "Crepúsculo": fundo azul-violeta médio, cartões um tom acima, texto claro, uma cor viva por área. Você valida num laboratório de design antes de eu aplicar | Reduz o risco de refazer tudo por causa de cor |

## Críticas e alertas

1. **"Entrar uma vez e pronto" briga com recompensa diária.** XP, colheita e presentes pedem abertura diária. Solução: concluir pela própria notificação (botão "Feito"), colheita que acumula até 3 dias, sequência semanal e resumo semanal.
2. **Aviso exato + offline só o app nativo entrega.** No PWA o aviso vem do servidor (precisa de internet na hora, atraso de até ~1 min). No Android nativo vou adicionar a permissão de alarme exato. Se o uso principal for PWA, a recomendação é distribuir o APK.
3. **iPhone aceita no máximo 64 avisos agendados.** Uma rotina cheia passa disso. Agrupo regras (bloco em todos os dias = 1 regra) e, se ainda exceder, agendo os mais próximos e renovo a cada abertura.
4. **Economia sem onde gastar.** Sem banners, sons e MyPlant, sobram poucos itens. O plano reprecifica cosméticos e cria a Folga; sem isso as Folhas viram número decorativo.
5. **Quadro estilo GitHub Projects combina mais com tarefas únicas do que com rotina que se repete.** Fica como terceira visão (colunas A fazer / Agora / Feito do dia); a principal é a Agenda.
6. **Tema médio exige cuidado com contraste** (texto claro sobre fundo colorido) e muitas animações exigem respeitar "reduzir movimento" e aparelhos fracos. Tirar o Three.js (MyPlant) alivia bastante o app.
7. **Tamanho real da obra:** 770 arquivos no cliente e 39 mil linhas de CSS. Por isso fases, com lint/testes/build verdes ao fim de cada uma.

## Como fica o app

**Navegação:** Início · Rotina · Treino · Alimentação · Perfil. Barra superior: nível (anel de XP), 🔥 semanas, Folhas, Folhas douradas, caixa de entrada. Rotas antigas redirecionam (`/atividades`→`/rotina`, `/myplant`→`/`, `/amigos`→`/perfil?aba=amigos`, `/progresso/niveis`→`/perfil`).

**Rotina (`/rotina`)**
- **Agenda** (padrão): faixa da semana com anel de progresso por dia; lista do dia por horário com estados *a seguir, agora, atrasado, feito, pulado*; grupo "Qualquer hora"; deslizar para concluir/pular; botão **+**.
- **Semana**: grade de 7 colunas por hora; tocar num espaço cria o bloco já com dia e hora; "Copiar dia para…".
- **Quadro**: colunas A fazer · Agora · Feito; arrastar para Feito conclui.
- **Editor do bloco**: nome (sugere ícone e cor enquanto digita), horário, duração (15/30/45/60/90/120 ou livre), dias (hoje, dias úteis, todos, escolher, ou data única), tipo (Tarefa / Só aviso), aviso (na hora, 5–30 min antes, no fim, lembrar de novo se não concluir), passos opcionais (checklist).
- **Avisos**: uma central com três grupos — *Da rotina* (um por bloco, liga/desliga e antecedência), *Meus avisos* (os personalizados de hoje, com intervalo; modelos Beber água, Orar, Alongar, Remédio) e *Fixos* (Treino e Refeições, sem excluir; Peso só aparece se ativado em Alimentação; Resumo da manhã e Resumo da semana opcionais).

**Início (painel):** agora/a seguir com ✓ grande · colheita do dia · metas de hoje com presentes · sua semana (dias ativos e sequência) · missões · treino de hoje · alimentação de hoje · amigos · "enquanto você estava fora".

**Economia e progressão** (valores em constantes nomeadas; limites nunca aparecem na tela)

| Item | Regra |
| --- | --- |
| Bloco-tarefa concluído | 15 XP; +5 se pontual (de 30 min antes do início até 60 min depois do fim) |
| Limite diário da rotina | 10 primeiros blocos valem cheio, depois 3 XP cada; teto oculto de 280 XP |
| Dia perfeito | Todos os blocos-tarefa do dia (mín. 3): +30 XP |
| Treino | Primeiro do dia: 100–150 XP (igual a hoje) |
| Colheita diária | 99–250 Folhas; 2% de jackpot de 500; douradas junto: +1 (12%), +3 (3%), +10 (0,1%); guarda até 3 dias |
| Metas do dia | Rotina (3 blocos, ou todos se forem menos), Treino (nos dias de treino), Alimentação (refeições planejadas). Cada meta = 1 presente, coletável por 48 h |
| Missões | 3 diárias (15 XP), 3 semanais (50 XP + 100 Folhas), 3 mensais (150 XP + 300 Folhas + 1 dourada) |
| Onde gastar | Molduras, títulos e efeitos reprecificados (≈300 a 15.000 Folhas por raridade; míticos em douradas), Folga 1.500 Folhas, vaga de treino salvo 20 douradas (hoje 1.000) |

Ritmo esperado: ~300 XP/dia para quem usa bem → nível 10 em ~9 dias, 20 em ~6 semanas, 30 em ~4 meses, 50 em ~15 meses. Máximo teórico ~650 XP/dia.

**Offline**

| Funciona sem internet | Precisa de internet |
| --- | --- |
| Abrir o app e ver o último estado de todas as áreas | Entrar/criar conta |
| Criar, editar, concluir e pular blocos | Colheita, presentes, loja, códigos |
| Avisos no app nativo (alarmes locais) | Avisos no PWA |
| Treinar e concluir treino | Amigos, busca, ranking |
| Registrar refeição (catálogo em cache) | Google Agenda, importar plano |

O que é feito offline entra numa fila, aparece na hora com o XP previsto e é confirmado pelo servidor ao reconectar (aceita até 7 dias de atraso).

**Pasta `trash/`:** uma subpasta por recurso, mantendo o caminho original dentro dela (restaurar = mover de volta), com `README.md` índice. Movida com `git mv`. Fora de build, lint, testes e deploy. `trash/myplant/` é autocontida (cliente, servidor, shared, mídia, docs e um README com as 23 tabelas `plant_*`, as funções SQL e como exportar os dados). **As tabelas e os dados do MyPlant ficam intactos no banco**, congelados.

## Fases

Cada fase termina com `lint`, `test` e `build` verdes, uma entrada no `DEVLOG.md` e um resumo para você. Commits e push só quando você disser "Manda pro GitHub".

### Fase 0 — Preparação (pequena)
- Criar a branch; conferir as variáveis do ambiente Preview no Vercel.
- Copiar este plano para `docs/internal/REBUILD_PLAN.md` com checklist das fases (memória entre sessões).
- Criar `trash/README.md` e excluir `trash/` em `client/tsconfig.app.json`, `server/tsconfig.json`, os dois `eslint.config.js`, `client/vitest.config.ts` e `.vercelignore`.

### Fase 1 — Base visual (grande)
- `client/src/styles/tokens.css` (cores, raios, sombras, espaços, durações); fontes hospedadas em `client/public/fonts/`; remover Google Fonts e `Press Start 2P` de `client/index.html`.
- Kit em `client/src/components/ui/`: restilizar `GameButton`, `GameTabs`, `GameSwitch`, `Modal`, `AppSurface`, `StatTile`, `XpBar`, `GameToast` mantendo as APIs; novos `Card` (com cor por área e arte de fundo), `ProgressRing`, `Chip`, `Pressable`, `CountUp`, `Broto` (mascote em SVG com humores) e `BrotoLoader`.
- Artes de fundo dos cartões em CSS/SVG (folhas, ondas, pontos, raios, topografia, aurora): `styles/card-art.css`.
- Loading: `PageLoader` passa a usar `BrotoLoader` (broto que nasce, balança e pisca, só CSS; mantém o `PageLoadingProvider`). Para `trash/loading-cat/`: `EvolynLoadingAnimation`, `LoadingMascot`, `config/system-loading.ts`, `public/assets/loading_evolyn.json|.lottie`, `scripts/prepare-loading-animation.ps1`. Atualizar `client/public/boot-shell.css`.
- Casca: `AppLayout`, `TopNavbar`/`GameHud`, `PrimaryBottomNav`, `lib/primary-nav.ts`, `AnimatedBackground`. Para `trash/banner-skins/`: `lib/banner-appearance.ts`, `BannerPickerModal` e as classes `game-card-banner--*`.
- Laboratório `/design-lab` (só em desenvolvimento) com componentes e 3 telas de exemplo em 2 paletas.
- **Pronto quando:** você escolheu a paleta; contraste AA conferido; casca nova navegando.

### Fase 2 — Base offline (grande)
- Service worker com precache: `client/src/sw/sw.template.js` (mantém push, `notificationclick` e `SKIP_WAITING`) + `scripts/build-sw.mjs`, que grava `dist/sw.js` com a lista de arquivos e o build. App e mídia vêm do cache; `/api` e `/version.json` sempre da rede. Preserva a regra Build ≠ Release de `AppUpdateContext`.
- Dados: `@tanstack/react-query` com persistência em IndexedDB (`client/src/offline/query-client.ts`), separada por conta e limpa no logout. Conferir a documentação atual ao instalar.
- Fila: `client/src/offline/mutations.ts` — alterações nomeadas, ids gerados no aparelho, execução em ordem, retomada ao reconectar.
- Sessão: `AuthContext.refreshUser` só encerra em 401; sem rede usa o último usuário salvo. `AppContext` passa a ler usuário, estatísticas, exercícios, histórico e presets pela mesma cache.
- Rede: `useNetworkStatus` (`navigator.onLine` + `@capacitor/network` + falha de requisição) e `OfflineBanner`: faixa fina "Sem internet · N alterações guardadas" que some ao rolar para baixo e volta ao rolar para cima; ao reconectar, "Sincronizando…" e "Tudo em dia".
- **Pronto quando:** abrir em modo avião mostra o último estado sem deslogar; testes da fila passam.

### Fase 3 — Limpeza para o trash (média)
- `trash/myplant/`: `client/src/features/myplant/`, `pages/MyPlant*.tsx`, `lib/api/plant*.ts`, `public/media/myplant/`, `server/src/routes/plant.ts`, `services/myplant*.ts`, `quest-myplant-progress.ts`, `shared/myplant*.ts`, docs `MYPLANT*.md`. Remover as pontas: `App.tsx` (`MyPlantMusicScope`), `shared/reminders.ts` (`deriveMyPlantReminder`), `reminder-push.ts`, `reminder-sources.ts`, `DailyGiftOverlay`, `shared/quests/catalog.ts`, sons de planta em `lib/sounds/engine.ts`. Remover `three`, `@react-three/fiber`, `@types/three`.
- `trash/level-path/`: `pages/LevelPathPage.tsx`, `features/level-path/`, `HomeCaminhoSection`, `lib/api/level-rewards.ts`, `routes/level-rewards.ts`, `services/level-rewards.ts`, `data/level-reward-track.ts`, `styles/level-path.css`, `evolution-map.css`. Cosméticos de trilha passam a destravar sozinhos ao atingir o nível.
- `trash/streak-recovery/`: `StreakRecoveryPrompt`, `shared/streak/recovery.ts`, rotas `/workouts/streak/recover` e `/match-record`, botão "igualar recorde" em `ProfileProgressPanel`.
- `trash/sound-packs/`: `SoundPackSection`, definições extras de `lib/sounds/catalog.ts`, itens `som_*` da loja (os ids continuam válidos como toque de aviso).
- `trash/admin-test-codes/`: `services/admin-test-codes.ts`, `admin-test-state.ts`, `code-redeem.ts`, rota `/admin/test-code`, `lib/admin-test-feedback.ts`, parte de `AdminQaTab`.
- `DailyXpCapBanner` e textos que mostram limite de XP saem da tela.
- **Pronto quando:** nenhuma referência viva aos recursos movidos; tabelas intactas; app funcionando.

### Fase 4 — Rotina e Avisos (a maior)
- **Banco** (migration nova): `routine_blocks` e `routine_block_logs` (id gerado no aparelho; uma linha por bloco por dia; `status` feito/pulado/desfeito); função `evolyn_apply_economy_delta_v3` (sem conversão em Folhas, aceita datas passadas); `complete_routine_block_atomic` (idempotente, aceita até 7 dias atrás, teto calculado pelo próprio dia). Tabelas só para o serviço, como as demais.
- **Shared:** `shared/routine/` (tipos, ocorrências do dia/semana, modelos de rotina) e `shared/economy/xp-rules.ts`, com teste de paridade TypeScript ↔ SQL.
- **Servidor:** `routes/routine.ts`, `services/routine.ts`, `repositories/routine-repository.ts`; Dia Ativo sempre por `recordValidDailyAction`.
- **Cliente:** `pages/RoutinePage.tsx` e `features/routine/` (Agenda, Semana, Quadro, editor, cartão do bloco, `useRoutine`).
- **Avisos:** `deriveRoutineBlockReminders` em `shared/reminders.ts`; `reminder-push.ts` e `usePersonalizedReminders` passam a ler blocos; central nova em `features/alerts/` a partir de `ReminderCenter` e `DerivedNotificationCenter`; ações da notificação Feito / Adiar 15 min / Pular (`notification-scheduler.ts`, `notification-catalog.ts`, `sw.js`). No PWA o "Feito" conclui sem abrir o app, com um token de uso restrito enviado no próprio aviso.
- **Android:** permissão de alarme exato no `AndroidManifest.xml` + checagem e convite para ativar na aba Avisos. Limite de avisos por plataforma em vez dos 64 fixos.
- **Google Agenda:** `services/google-calendar.ts` exporta blocos como eventos semanais com duração; sugestões viram blocos.
- **Dados existentes:** função idempotente que converte atividades (um bloco por horário; sem horário → "Qualquer hora") e rotinas antigas (um bloco com passos). Tabelas antigas ficam como histórico.
- Para `trash/activities-legacy/`: `pages/ActivitiesPage.tsx`, `features/activities/`, `DailyActivityMetaCard`, `QuickNote`, `BlocoNotasCard`, `shared/bloco-notas.ts`, rota `/users/me/lembrete-xp`, rotas antigas de atividades/rotinas.
- **Pronto quando:** monto a semana do seu exemplo (7h30 correr … 21h dormir), recebo os avisos, concluo pela notificação e offline, e tudo sincroniza.

### Fase 5 — Economia e progressão (grande)
- **Sequência semanal:** `shared/streak/weekly.ts`, tabela `week_results` (resultado de cada semana fechada), `services/gamification.ts`; sequência inicial calculada do histórico de `active_days`; ajuste "Meta semanal" nas Configurações; conquistas `streak_*` remapeadas para semanas (ids preservados, quem já tem mantém).
- **Colheita:** `shared/economy/daily-harvest.ts`, tabela `daily_harvest_claims`, função `claim_daily_harvest_atomic`, rota `/api/harvest`. Sorteio no servidor.
- **Metas e presentes:** `shared/goals/daily-goals.ts`, tabela `daily_goal_claims`, reaproveitando `rollDailyGiftReward` e a proteção contra azar de `gift-xp-pity.ts`. O presente da Alimentação passa a ser uma das metas.
- **Missões:** reescrever `shared/quests/catalog.ts` para rotina/treino/alimentação; liquidação automática em `services/quests.ts` usando `quest_assignments`/`quest_claims`; recompensas ainda não vistas voltam no Início.
- **Códigos para todos:** tabelas `reward_codes` e `reward_code_redemptions`, função `redeem_reward_code_atomic`, rota `/api/codes/redeem` com limite de tentativas. Catálogo começa vazio; criar um código = inserir uma linha (e uma aba simples no `/admin`). Reescrever `docs/internal/CODES.md`.
- **Nível:** `shared/types/xp-level.ts` (máximo 100, custo fixo acima do 50).
- **Conversões no lançamento** (idempotentes, com recibo por conta): Frozen → Folgas (7 para 1, máximo 2, resto reembolsado a 25 Folhas), reembolso de banners e sons, preços novos em `shared/cosmetics.ts`.
- **Pronto quando:** testes de regra e de SQL (PGlite) cobrem teto diário, data passada, repetição da mesma requisição e cada faixa do sorteio.

### Fase 6 — Início e camada divertida (média)
- Rota `/api/home` (`services/home.ts`) e `pages/DashboardPage.tsx` refeita com `features/home/`. Para `trash/home-legacy/`: `MomentumBar`, `InsightCard`, `WeekRetroCard`, `NextUp`, `DaySummary`, `LevelXpSection` e a rota `/api/day`.
- Animações: toque com mola em tudo que é tocável, entrada em cascata, ✓ desenhado, anéis que enchem, números que contam, confete, colheita com folhas voando até a carteira, jackpot, presente abrindo, "Semana garantida", dia perfeito com o Broto comemorando. Reaproveita `xp-orbs`, `leaf-flight`, `CelebrationBurst`, `GlobalEffectsHost`.
- Sons: um pacote único em `lib/sounds/engine.ts` (toque, aba, ✓ com tom que sobe a cada acerto seguido, meta, presente, colheita, jackpot, missão, semana, nível, erro). Tudo respeita "reduzir movimento" e o botão geral de som.
- Extras criativos: modo foco do bloco (cronômetro com a duração do bloco, conclui ao terminar), frases variadas do Broto nos avisos, selo da semana (bronze/prata/ouro).

### Fase 7 — Treino e Player (grande)
- **Treino:** dividir `pages/TrainingPage.tsx` (1.523 linhas) em `features/training/`: cartão "Treino de hoje" com Começar, faixa do plano da semana, lista de exercícios, Meus treinos, Biblioteca, ajustes numa folha, evolução. CSS novo sobre os tokens; `builder.css` e `training-polish.css` saem.
- **Player:** tirar a lógica de `pages/PlayerPage.tsx` (1.434 linhas) para `features/player/useWorkoutSession.ts` (estados puros, testáveis, usando `shared/workout-player.ts` e `workout-session-storage.ts`). Tela nova em grade fixa de `100dvh`, **sem rolagem**: topo (fechar, progresso, tempo, música num botão) · demonstração (encolhe primeiro em tela baixa) · nome e meta · cronômetro/repetições · ações. Paisagem em duas colunas. Descanso, troca de lado, pausa, saída e vitória redesenhados. Conclusão entra na fila offline.
- **Pronto quando:** sem rolagem nem corte em 320×568, 360×640, 390×844, 768×1024 e paisagem; treino completo offline sincroniza depois.

### Fase 8 — Perfil, Amigos e Configurações (média)
- **Perfil** com abas Resumo (sequência, blocos, treinos, calendário de constância, recordes), Amigos e Conquistas. Saem: contador de visualizações, curtidas, banner e o simulador de definição (para `trash/profile-legacy/`); dados do corpo vão para Configurações.
- **Amigos:** busca por nome/#tag, adicionar, pedidos (adicionar de volta / recusar), lista com nível e semanas, ranking semanal entre amigos, convite por link e QR, "Incentivar 👏" (1 por amigo por dia). Reaproveita `routes/social.ts`, `follow-repository.ts`, `lib/api/social.ts`. `FriendsPage` vira aba.
- **Configurações:** Áudio sem pacote; Códigos para todos; "Como funciona" no lugar de "Regras de XP" (sem limites); tutorial novo em `onboarding-tutorial-slides.ts`; meta semanal; reduzir animações; **Sobre** só com a versão (sem Build) e empilhado em telas ≤ 360 px.

### Fase 9 — Alimentação, entrada e administração (média)
- Alimentação: `styles/nutrition.css` nos tokens e cartões novos; meta do dia aponta para o Início; registro offline; lembrete de peso continua nascendo em Progresso.
- Boas-vindas/login/cadastro no tema novo; onboarding com "Monte sua rotina" (modelos: trabalho 9–18, estudante, home office, em branco) e permissão de avisos.
- Administração: ajuste visual mínimo.

### Fase 10 — Lançamento (média)
- Acessibilidade (contraste, foco, áreas de toque de 44 px), desempenho em Android simples, sem rolagem lateral.
- Marca e nativo: `manifest.webmanifest`, `theme-color`, textos de descrição, `capacitor.config.ts`, splash e ícones, `npm run cap:sync`.
- Textos legais (dados guardados no aparelho, amigos, sorteio da colheita) — ler `../DOACOES.md` antes de tocar em termos e privacidade.
- Docs: `AGENTS.md` (Perfil no menu, rota `/rotina`, regra do trash, regras offline), `NOTES.md` reescrito nas partes de economia/sequência/rotina, `README.md`, `docs/GUIA-DO-USUARIO.md`.
- Aplicar as conversões, mesclar na `main`, checar Quality gates e Vercel, tag `evolyn-v<versão>` e GitHub Release.

## Nada cai: seu pedido → onde entra

| Pedido | Fase |
| --- | --- |
| Offline + aviso que some ao descer | 2 (e 4, 7, 9 por área) |
| Tirar recuperar sequência; sequência semanal | 3 e 5 |
| Início como painel | 6 |
| MyPlant desativado, guardado em `trash/myplant/` | 3 |
| Perfil no lugar do MyPlant, último do menu | 1 e 8 |
| Tirar skins de fundo; fundo padrão bonito | 1 |
| Amigos no perfil | 8 |
| Tema único, médio e colorido; artes nos cartões | 1 |
| Rotina semanal com horário, duração, visões e aviso na hora | 4 |
| Tirar notas rápidas e a meta de atividades | 4 (metas novas na 5) |
| Mais animações e sons | 6 |
| Missões automáticas; XP com limite invisível; rebalanceamento | 5 |
| Tirar caminho de nível e suas recompensas | 3 |
| Loading novo sem `.json` | 1 |
| Treino redesenhado; Player refeito sem rolagem | 7 |
| Tirar pacote de sons | 3 e 8 |
| Códigos para todos, sem códigos de teste | 3 e 5 |
| Regras de XP e tutoriais atualizados | 8 |
| Sobre sem Build, bom em tela pequena | 8 |
| Perfil enxuto; tirar o que só enche | 8 (e 6 no Início) |
| Alimentação no visual novo | 9 |
| Colheita 99–250, jackpot, douradas, 0,1% de +10 | 5 e 6 |
| Presentes das metas, no Início | 5 e 6 |
| Avisos ligados à rotina; fixos de treino e alimentação; peso só se ativado | 4 |

## O que será reaproveitado

- Datas e semana: `shared/utils/timezone.ts`. Dia Ativo: `recordValidDailyAction` (`server/src/services/active-day.ts`).
- Avisos: `shared/reminders.ts` (modelo, regras nativas, intervalo), `lib/platform/notification-scheduler.ts` (ações e adiar), `services/reminder-push.ts`, função `acknowledge_personal_reminder_delivery`.
- Sugestão de ícone/cor pelo nome: `shared/activities/templates.ts` e `template-match.ts`.
- Missões e presentes: tabelas `quest_assignments`/`quest_claims`, função `claim_quest_reward`, `rollDailyGiftReward`, `DailyGiftOverlay`.
- Interface: `AppSurface`, `Modal`, `WheelNumberPicker`, `usePageTab`, `body-scroll-lock`, `@dnd-kit` (Quadro), `PageLoadingProvider`, `lazyWithRecovery`.
- Efeitos e som: `lib/xp-orbs.ts`, `lib/leaf-flight.ts`, `CelebrationBurst`, `GlobalEffectsHost`, `lib/sounds/engine.ts`.
- Treino: `workout-session-storage.ts`, `shared/workout-player.ts`, `shared/workout-timer.ts`, `WorkoutTimerRing`, `ExerciseDemo`, `useTrainingMusic`.
- Social: `routes/social.ts`, `follow-repository.ts`, `qrcode-generator` (como em `PixQrCode.tsx`).
- Utilidades: `idempotencyKeyToUuid`, `usePreferencesPersist`, `consume_auth_rate_limit`, testes SQL com PGlite.

## Verificação

- **A cada fase:** `npm run check:text-encoding`, `npm run lint`, `npm test` (cliente com `--maxWorkers=4` se o timeout conhecido do `AdminPage.test` aparecer), `npm run build`; `npm run cap:sync` quando tocar em nativo.
- **Regras:** testes unitários de ocorrências da rotina, XP e teto, sequência semanal, faixas da colheita e missões; paridade TypeScript ↔ SQL.
- **Banco:** migrations testadas em PGlite e com SQL de fumaça revertido antes de aplicar; depois, conselheiros de segurança do Supabase e `supabase/diagnostics/global-integrity.sql` zerado.
- **Offline (manual, no preview e no aparelho):** instalar, modo avião, abrir, criar bloco, concluir, treinar, registrar refeição; reconectar e conferir que tudo subiu uma única vez.
- **Avisos:** Android nativo (hora exata com o aparelho parado, botão Feito, adiar), PWA (push e Feito sem abrir), iPhone (limite de 64).
- **Player:** capturas nas cinco resoluções da Fase 7, sem rolagem.
- **Lançamento:** conta de teste antiga confere sequência convertida, Folgas, reembolsos e atividades transformadas em blocos; dados do MyPlant continuam nas tabelas.
