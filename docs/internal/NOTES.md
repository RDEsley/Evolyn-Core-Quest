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
- As migrations anteriores à 1.0 continuam no repositório de propósito: elas recriam o banco do zero (QA local, Supabase preview, testes PGlite) e criam as tabelas que a 1.0 ainda usa. Apagar exigiria uma migration de base única e reescrever o histórico de produção; não vale o risco.
- Evitar snapshots completos de perfil quando apenas campos específicos mudaram.
- Preferir escritas parciais quando aplicável para reduzir risco de sobrescrever alterações concorrentes.
- Ter cuidado especial com alterações concorrentes em `preferencias`.
- Autosave de áudio (Settings) envia **somente** `som_habilitado` + `sfx_volume` via `mergePreferencias`; persistência coalescida (last-write-wins). Não espalhar `user.preferencias` no client.
- `activity-quick-card*` é estrutura de swipe da Activity. Rotinas usam `routine-card*`; Home “A seguir” usa `next-up-card*`. Não reutilizar classes estruturais de swipe como tokens visuais.
- Dados de rotina e atividades **não** entram em `preferencias`. A fonte é `activities`, `routines`, `activity_logs`.
- Toda ação diária válida (treino, atividade, rotina; hidratação/MyPlant no futuro) passa por `recordValidDailyAction` em `server/src/services/active-day.ts`. O Streak lê `active_days`, não o histórico de treino.
- A Meta de Atividade usa `xp_diario.activity_pontos_hoje` (alvo 100) e libera o Presente Diário; XP de Atividades + Notas Rápidas fica separado em `activity_ganho_hoje`, com teto interno de 500/dia. A RPC valida os dois valores sob lock; não derive Pontos do XP legado.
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
- Estimativa (`shared/nutrition/targets.ts`): fator de atividade escolhido no setup (1,2 / 1,375 / 1,55 / 1,725); piso = maior entre BMR e 1500 (H) / 1200 (M); **sem teto por kg** — o teto antigo (40 kcal/kg) deixava pessoas magras sem meta em "manter"/"ganhar" e o setup não salvava. Só devolve `null` sem dados, com menos de 18 anos ou acima de 6000 kcal.
- Plano do dia: `scaleMealPlanToTarget` ajusta as porções das sugestões automáticas à meta (fatias por refeição, 0,5×–3×). Plano importado nunca é alterado.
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

## Boot / carregamento

- Carregamento padrão: `BrotoLoader` (SVG + CSS, sem arquivo de animação). `PageLoader` continua coordenado por `PageLoadingProvider`: um único Broto atravessa boot → chunk → dados; o slot de boot tem prioridade.
- `AppBootGate` mantém os providers montados sob a camada de abertura só no cold start; conteúdo atrás fica `inert`. Prazo máximo de 8 s; a abertura não reaparece em navegação ou refetch. A splash nativa some após dois frames React.
- `public/boot-shell.js` é só recuperação: se o app não abrir em 12 s ou quebrar antes do boot, mostra "Recarregar".
- `main.tsx` monta o React sem esperar a limpeza de notificações entregues.
- O carregamento antigo (Lottie, abertura sazonal, dicas) está em `trash/loading-cat/`.

## Tema 1.0 e casca

- Cor, forma e movimento das telas novas vêm só de `styles/tokens.css`. Telas novas vivem dentro de `.ev` e usam as peças de `components/ui` (`Card`, `Button`, `Chip`, `ProgressRing`, `Broto`). Não escrever cor solta em tela nova.
- Cor por área via `data-tone` (brand, rotina, treino, alimentacao, xp, social, dourada, lilas, perigo). Texto colorido sobre superfície usa `--tone-tint`, nunca a cor de preenchimento.
- `ev-bridge.css` é temporário: adapta peças das telas antigas ao fundo novo. Remover quando a última tela antiga for refeita.
- Menu: Início · Rotina · Treino · Alimentação · Perfil (`lib/primary-nav.ts`). Perfil saiu da barra superior.
- Perfil e Amigos usam o tom `lilas` (decisão do mantenedor em 2026-11-14: nada de rosa no perfil). O tom `social` continua existindo como cor de bloco ("Rosa").
- Pets: catálogo e regras em `shared/pets.ts`; desenho em `components/ui/pet/` montado por `PetArt.tsx` (ver "Pets animados"; o `Broto` usa o pet escolhido via `lib/pet-store.ts`, salvo em `localStorage evolyn:pet`). Escolha em `cosmeticos.pet_equipado`; posse = grátis ∪ conquista ∪ `pet_<id>` em `cosmeticos.desbloqueados`. Compra por `purchase_pet_atomic` (preço vem do servidor). Imagens estáticas (avisos, Open Graph) são geradas — ver docs/BRANDING.md; ao mudar o desenho, gere de novo.
- Loja (`/api/store`, `features/store/StoreSheet.tsx`) abre pelo evento `evolyn:open-store` (carteira da barra superior, Perfil, convite do Início). Troca de douradas por `exchange_golden_leaves_atomic` com ofertas fixas em `shared/economy/store.ts`. Pacotes pagos: só vitrine; `POST /store/checkout` responde 503 até existir provedor. **Nunca creditar pacote sem confirmação do provedor (webhook)**. Antes de ativar: termos de uso, e Google Play/App Store exigem o faturamento deles para bens digitais nos apps nativos.
- Convite `/u/<id>`: rota do Express (rewrite no `vercel.json`) devolve HTML com Open Graph (nome, nível, semanas e imagem do pet) e redireciona para `/perfil/<id>`. Links compartilhados usam `lib/share-links.ts` (no app nativo a origem é o site público).
- ADM não ganha conquistas de graça: `syncUserGamification` recalcula as do ADM do zero (progresso real e "% dos jogadores" sem inflar). Cosméticos e exercícios continuam todos liberados.

## Economia 1.0

- Todo crédito novo passa por `evolyn_wallet_grant` (XP sem virar Folhas; `moedas_xp_blocos` acompanha o XP para o conversor antigo nunca pagar retroativo). O treino ainda usa `evolyn_apply_economy_delta` e rende poucas Folhas pela conversão antiga — decisão consciente até a Fase 7.
- Folhas vêm da colheita diária (`/api/rewards/harvest`), missões semanais/mensais e presentes. Sorteios só no servidor (`crypto.randomInt`). Números em `shared/economy/daily-harvest.ts` e na RPC (faixas validadas no SQL).
- Colheita v2 (`claim_daily_harvest_v2`): só o dia de hoje (SP), sem acumular; uma recompensa por vez — Folhas 9–99 (curva, altos raros) **ou** douradas 2–10 (1%); jackpot 0,01% = 200 Folhas ou 20 douradas. A RPC antiga `claim_daily_harvest_atomic` fica só por compatibilidade de deploy.
- Presentes das metas = "caixa" (`shared/economy/loot-box.ts`): borda de perfil por raridade (Comum 35%, Rara 15%, Épica 5%, Lendária 0,5%, Secreta 0,001% = Especial) ou Folhas no resto; borda repetida vira Folhas. Presente não dá mais douradas, XP nem Folga. Sorteio à parte de 0,001% para o pet Violinista (`pet_violinista` em `desbloqueados`).
- Missões diárias rendem presente (`shared/economy/mission-gift.ts`): Comum 1 recompensa, Épico 3, Lendário 4 (dificuldade por id de missão); cada recompensa é um sorteio da caixa. `POST /api/quests/:id/gift` + `claim_mission_gift_atomic` (tabela `mission_gift_claims`, um por missão/dia). O XP da missão continua automático. As "Metas de hoje" saíram do Início e a meta da Alimentação saiu da página (as rotas antigas de metas ficam por compatibilidade).
- O presente das refeições (Alimentação) é o mesmo da meta `alimentacao`: o cliente abre `goal:alimentacao` e `/nutrition/meal-reward/claim` só delega. `claim_daily_gift_atomic`/`claim_nutrition_meal_reward_atomic` não aceitam `border`/`pet` — não voltar a usá-las.
- Bordas de pódio (bronze/prata/ouro) saíram da interface; `moldura_equipada = 'especial'` é desenhada como `borda_especial`. Bordas novas: `styles/profile-borders.css` (anel em `::before`, detalhe em `::after`, tamanhos em %).
- Pets pagos com dinheiro (Luminho, Espírito R$ 19,90; Violinista R$ 39,00): `unlock.tipo = 'dinheiro'`; checkout responde 503 até haver provedor de pagamento. Quem comprou antes com douradas continua dono.
- Painel de testes do admin (botão flutuante): `/api/admin/test/{reset-day,reset-account,grant}` agem só na conta do próprio admin; presentes em prévia usam a fonte `preview` do overlay (sem servidor, sem crédito).
- Metas do dia: `/api/rewards/goals` calcula na hora (sem tabela de progresso); `daily_goal_claims` garante um presente por meta/dia. O SQL aceita ontem, mas o cálculo de metas de ontem ainda não existe.
- Missões: `listQuestsForUser` liquida as concluídas na própria leitura (`claim_quest_reward_v2`, idempotente por missão/período). `POST /quests/:id/claim` ficou só por compatibilidade.
- Sequência: `gamificacao.semanas_atual/semanas_maior` são as oficiais na interface; `streak_atual` (dias) ainda alimenta conquistas antigas. Meta semanal em `preferencias.meta_semanal_dias` (1–7, padrão 3). Folga = item `frozen_streak`; `apply_weekly_streak_protection_atomic` só consome se cobrir a ponte inteira.
- Códigos: `reward_codes` sem catálogo no repositório; criar código é inserir linha no banco (nunca versionar códigos ativos). `docs/internal/CODES.md` antigo está em `trash/admin-test-codes/`.
- Nível: máximo 100, custo fixo de 7 500 XP do 50 em diante (`shared/types/xp-level.ts`). A função SQL `evolyn_xp_level_from_total` ainda reflete a curva antiga e só era usada pelo Caminho da Evolução (retirado).

## Rotina 1.0

- Fonte: `routine_blocks` (um bloco = horário + dias ou data única) e `routine_block_logs` (uma linha por bloco/dia, status `done|skipped|undone`, idempotente por `last_op_id`). Atividades/Rotinas antigas são só histórico.
- Toda conclusão passa por `complete_routine_block_atomic` (XP, teto do dia, dia perfeito) e depois por `recordValidDailyAction(..., 'routine_completed')` com o horário da conclusão. Os números de XP vivem em `shared/economy/xp-rules.ts` e no SQL; o teste `routine-blocks-sql.test.ts` exige paridade. Mudar valores = migration nova + constantes.
- Só tarefas contam para progresso e XP; blocos "só aviso" nunca rendem XP.
- XP da rotina é **por dia** (desde 2026-11-14): pago uma vez, quando todas as tarefas daquele dia estão feitas, e registrado em `routine_day_bonuses`. Desmarcar não tira o XP; marcar de novo não paga outra vez. O cliente comemora uma vez por dia (`awarded_days` + localStorage), nunca a cada ✓.
- Bloco de dia anterior marcado hoje conta como dia ativo **naquele dia** (`logRoutineBlock` usa meio-dia de `day_key`), não hoje.
- "Concluir" na notificação do PWA: o push de tarefa leva `data.actionToken` (JWT com chave derivada `JWT_SECRET:routine-action-v1`, um bloco + um dia, 36 h). O SW chama `POST /api/routine/notification-done` sem sessão; o `op_id` sai do hash do token (idempotente). Esse token nunca vale como sessão e vice-versa — não trocar a derivação da chave.
- A importação de atividades antigas depende do índice único completo `idx_routine_blocks_user_legacy_ref` (o upsert não usa índice parcial). Ela nunca pode derrubar a listagem de blocos.
- Escritas do cliente vão pela fila `offline/outbox.ts` (PUT de bloco por id gerado no aparelho, DELETE idempotente, POST de log com `op_id`). Não chamar a API de rotina direto da tela.
- Avisos dos blocos: ids `block:<id>:start|end|follow` (tarefa, ação Concluir) e `block-notice:<id>:...` (aviso). Derivados na hora (`deriveRoutineBlockReminders`), nunca salvos em preferências. Horários que passam da meia-noite não geram aviso.
- Android: alarme exato só com `checkExactNotificationSetting` autorizado (`isExactNotification` por notificação); sem isso o plugin abriria os ajustes sozinho a cada sincronização.

## Offline

- Leituras: `fetchJson` grava todo GET autenticado em IndexedDB por conta e devolve a última cópia quando a rede falha (evento `evolyn:served-from-cache`). Rotas em `NEVER_CACHE` (`offline/http-cache.ts`) ficam de fora. O cache nunca é fonte de verdade.
- Sessão: só resposta 401 encerra o login. Falha de rede ou 5xx mantém o token. `evolyn:last-user-id` diz de quem é o cache antes de `/users/me` responder; logout apaga o cache da conta.
- Estado da rede: `offline/network-status.ts` (resultado real das requisições + eventos do navegador). Não usar `navigator.onLine` direto.
- Service worker: guarda o app no install (lista injetada por `scripts/build-sw.mjs`), sem `skipWaiting` automático — o build novo assume quando o app fecha ou no "Atualizar". `/api` e `/version.json` nunca passam pelo cache do SW. Mídia entra no cache no primeiro uso.
- Gravações offline: Rotina, refeições e conclusão de treino (`workout.complete`, idempotente por `completion_id`, com `concluido_em` do aparelho aceito até 7 dias) usam a fila; outras áreas sem rede mostram erro até entrarem nela.
- Voo de Folhas até a barra superior: o saldo fica segurado durante o voo e é solto no pouso por `WALLET_CHANGED` ou, se ninguém emitir, pelo próprio `useWalletLandingTweens`.

## QA local

- `scripts/start-local-qa.ps1` sobe Supabase local + API + app. Migrations novas do repositório são copiadas e aplicadas no banco de QA a cada execução. A API de QA precisa de porta livre (o script recusa porta ocupada; use `-ApiPort`). Um `npm run dev` comum lê `server/.env`, que aponta para **produção**: nunca rode capturas ou contas de teste contra ele.

## Economia anterior (até a 0.8)

- Regras de Meta de Atividade, Notas Rápidas, Presente Diário por pontos e conversão de 1 Folha a cada 10 XP valem só para o histórico. Ver git da `main` e `trash/activities-legacy/`.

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
## Doação

- Doação voluntária por Pix estático em `SupportModal` (Configurações → Apoiar o Evolyn); código gerado no cliente por `lib/pix.ts` com a configuração de `lib/donation.ts`. Nada vai ao servidor: o app não sabe se alguém doou, então não existe contador nem mural de doadores.
- Doação nunca concede XP, Folhas, itens ou funções (Termos, cláusula 9). Não criar recompensa por doar.
- Convite de doação (`DonationInvite`, montado no `AppLayout`): cartão dispensável no fim do Início a partir da 3ª abertura e janela em duas etapas que abre sozinha uma única vez, a partir da 5ª. Contagem e escolhas ficam só em `localStorage` (`lib/donation-invite.ts`). Não abre por cima de tutorial ou celebração e não aparece no build nativo.
- Antes de publicar em lojas nativas, ocultar a doação no build nativo: Apple e Google restringem pagamentos fora do sistema de cobrança das lojas.

## Tema 1.0 em telas antigas

- Tela refeita fica dentro de `.ev` (cores por `data-tone`, que vale no próprio elemento `.ev`). `Modal` e `AppSurface` já entram em `.ev`.
- Para converter CSS antigo com cores claras fixas: `python scripts/theme-codemod.py <trecho-do-seletor> <arquivos.css>` (só mexe nas regras cujo seletor contém o trecho). Confira por captura depois.
- `styles/ev-bridge.css` é temporário: traduz `game-btn`, campos, `game-icon-btn` e utilitários Tailwind antigos dentro de `.ev`. Sai quando não houver mais telas antigas.

## Economia 1.0 (lançamento)

- Conquistas `streak_*` mantêm os ids antigos, mas medem semanas seguidas (`semanas_atual`/`semanas_maior`). Não renomear.
- Folga = item `frozen_streak` (aceita o legado `energy_drink`). Estoque máximo 2, preço em `shared/economy/folga.ts`.
- `20261113090000_launch_conversions.sql` só cria `evolyn_apply_launch_conversion(s)`; rodar uma vez no lançamento. Os preços de reembolso estão fixos na função e o teste compara com `shared/cosmetics.ts`.

## Rotina × planos, verificação de email e pets por cena

- Blocos criados pelos planos de Treino/Alimentação carregam `routine_blocks.plan_ref` (`training`, `nutrition:<refeição>`). `features/routine/plan-sync.ts` atualiza o bloco já ligado, adota um bloco manual de mesmo nome (Almoço, Treino…) ou cria; nunca duplica. Com bloco do plano avisando, `routineCoversPlanReminders` desliga o lembrete próprio do plano (cliente e `reminder-push`).
- `blockOccursOn` ignora a ocorrência cujo horário já tinha terminado quando o bloco foi criado (`created_at`): plano montado à noite não cobra o café da manhã do mesmo dia nem dias anteriores. Vale para agenda, Início e `dayProgress` do servidor.
- A Rotina só aceita marcar/desmarcar o dia corrente: o servidor recusa `day_key` anterior ao dia de `completed_at` (offline segue valendo). Respostas atrasadas do servidor não revertem o último toque (`latestLogOp` em `routine-store.ts`).
- Email: login continua próprio. `/api/auth/email/*` usa o Supabase Auth só para enviar/conferir o código OTP (usuário temporário apagado após conferir). Tabela `email_verification_status`: tudo fica desligado até `EMAIL_VERIFICATION_ENABLED=true` (env do servidor, após configurar template e SMTP); ligado, `required=true` vale só para contas criadas depois (bloqueio por tela); contas antigas veem aviso no perfil. **Exige** o template "Magic Link" do Supabase com `{{ .Token }}` e SMTP próprio (o padrão limita a poucos emails/hora).
- `Broto` aceita `scene` (`routine|training|nutrition`): define acessório, movimento e efeitos exclusivos dos pets lendários (`sceneFx` em `pet/designs.tsx`).

## Pets animados (camadas)

- Cada pet é uma lista de camadas (`pet/layers.ts`: `back|char|front|fx`, `anim`, `origin`, `pose`, `fixed`). Animado, o `Broto` põe cada camada num `<svg>` próprio e anima só transform/opacity no elemento HTML (`broto.css`: `.broto__pose` estado, `.broto__act` ações, `.broto__rig` respiração, `.broto__layer--<anim>`). Estático (listas, "reduzir movimento", imagens geradas) é um `<svg>` só via `PetArt`. Medidas do CSS em % da caixa 120×132.
- Desenhos: base em `pet/designs.tsx` + peças em `pet/parts.tsx`; pagos (Violinista, Luminho, Espírito) em `pet/premium-art.tsx`, carregado sob demanda (`pet/premium-registry.ts`; até chegar, aparece o desenho base). Scripts que geram imagens precisam de `await loadPremiumArt()`.
- Comportamento em `pet/usePetController.ts`: piscar irregular, piscada ao trocar de cara, gestos a cada 5,5–11 s, toque (`interactive`), eventos (`reacts`). Só os pagos com dinheiro têm assinatura (marco ou a cada 3 toques) e idle raro (12%). Douradas/lendários mantêm os efeitos de cena.
- Estado: `companion` aplica `usePetCondition()` (triste com ≥2 dias sem atividade, cansado com ≥5; `petConditionFor` em `shared/pets.ts`), calculado no Início a partir de `last_active` do `/home`. Só vale quando a tela não pede outro humor.
- Eventos: `emitPetEvent('celebrate'|'milestone')` em `lib/pet-store.ts` (bloco da Rotina, refeição, dia completo, treino salvo, semana garantida 1×/semana). Emitir tira a tristeza na hora.
- Pausa fora da tela (IntersectionObserver compartilhado + aba escondida). Som do violino: sintetizado (`playPetViolin`), só na apresentação, desligado por padrão (`evolyn:pet-sound`, liga na Loja) e mudo com o som do app desligado.
- Folhas de presente: sorteio de 10–55 por recompensa (`loot-box.ts`); épico = 3 sorteios, lendário = 4.
