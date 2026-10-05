# Evolyn — Development Log

Memória curta de desenvolvimento para continuidade entre agentes e sessões.

O Git continua sendo a fonte de verdade do histórico detalhado.

## 2026-10-05 — Coleção MyPlant e swipe

- Sete espécies e 22 visuais novos, compra/gifts com raridades e previews SVG. Idade/progresso próprios; cuidado diário global fixa árvore/meta na primeira rega, troca após 80% e preserva água restante. Produção 100–400/dia, chão 100, Broto antigo com track original.
- Migration `20261005173736` aplicada no projeto correto; rollout inicia desativado até publicação compatível. Integridade original e nova zerada, sem reparos; novas tabelas/RPCs service-only. Relatório e instruções em `MYPLANT_COLLECTION_DELIVERY_2026-10-05.md`.
- Presentes reservam item/preço antes da abertura, têm seis posições persistidas e overflow acessível no Inventário. Recompensas prontas animam o círculo; temas/árvores são procedurais, sem alteração de assets originais.
- Swipe completo conclui uma vez; gesto curto/vertical não conclui. Categorias receberam superfícies com contraste e nove templates novos. Meta alterada após primeira rega não muda a hidratação visual do dia; resgate atrasado de outra conta é descartado.
- Gates: 492 testes cliente e 872 servidor passaram, incluindo 18 testes SQL. Cliente validado isolado com dois workers após timeout lazy conhecido sob build concorrente; testes/checks preservados. Lint sem erros, build, mídia/áudio/encoding/diff e sync Android/iOS/Web passaram.
- Conferência local com API sintética em 320/360 px e desktop; sem aparelho físico ou medição de FPS. PGlite executa transações PostgreSQL locais com economia/pity reais, sem concorrência de conexões reais. Nenhuma publicação Git/release nesta rodada.

## 2026-10-04 — Fluidez mobile, receita e banners

- Boot, chunk e dados compartilham um player de loading, sem dupla animação ou reinício entre etapas. Asset original preservado e reprodução nos seus 30 fps; Lotties cobertos/offscreen pausam e retomam. Fallback não sobrepõe o SVG em preparação.
- MyPlant mantém paleta/geometria estáticas durante a rega. Regressão de 30 atualizações com aparência clonada confirma uma montagem de Ground/Canopy e duas de Trunk, enquanto partículas recebem todo o progresso. Crescimento/skins ainda atualizam a cena. Não representa medição de FPS no aparelho.
- Ficha da receita ocupa a tela com navegação oculta, X sticky e um scroll. Callback inline do pai não refaz GET; leituras obsoletas são abortadas e respostas antigas não alteram outra receita. Gravações confirmadas continuam atualizando o diário. Cancelamento/deadline da API cobrem também a leitura do body.
- Banner equipado aplicado à TopNavbar fixa e HUD temporário; contraste centralizado nas 14 skins atuais e consumidores, corrigindo Céu/Nevasca. Blur redundante sobre o fundo opaco removido. Áudios, imagens e arquivos de animação intactos; sem economia/migration.
- Gates: 462 testes cliente + 854 servidor verdes; lint sem erros (5 avisos Fast Refresh existentes), build, mídia, encoding/diff e cap:sync Android/iOS/Web passaram. Build mantém avisos conhecidos de chunks grandes/Lottie eval.
- Navegador integrado indisponível. Fluidez e aparência em Android/iOS físicos ainda requerem conferência; mudanças locais, sem commit/push nesta rodada.

## 2026-10-04 — Hardening global

- Base atual da main: `14ec2a9`; alterações desta rodada isoladas do trabalho local anterior. Health passa a retornar 503/degraded quando o probe falha. Sem redesign ou alteração de economia.
- Bug global de scroll após exclusão: AppSurface/Modal restauravam snapshots conflitantes de body overflow. Todos os overlays manuais agora compartilham proprietários do lock; regressões cobrem fechamento nas duas ordens, StrictMode e troca de página.
- Logout persiste hash SHA-256 do Bearer; middleware consulta a PK após validar JWT e falha fechado com 503. Tokens antigos compatíveis, novos jti únicos, múltiplos aparelhos independentes. Falha da limpeza de notificações não impede logout remoto. Recovery real continua bloqueado por ausência de fluxo/provider de reset; logout offline não comprova revogação.
- Auditoria PostgREST: 3.409 registros Warp na janela ~24 h, sem 5xx HTTP Supabase; cron reminders 1.440 sucessos e 360 respostas pg_net 200 sem timeout. Compatível com bug upstream #4799, sem provar origem de cada registro. Nenhum timeout/config alterado; dispatcher ganha ID/duração/contadores. Ver `GLOBAL_HARDENING_AUDIT_2026-10-04.md` para evidências e limites.
- Grants das 67 tabelas de aplicação explícitos como service-only; 14 tinham privilégios públicos amplos revogados. health_ping conserva apenas SELECT anon do keep-alive. Security Advisor após DDL: 68 INFO RLS sem policy intencionais. Aplicadas `20261004200014`, `20261004200017`, `20261004200419` no projeto `bhjpxkrqwllmtctqymhh`; histórico sincronizado.
- Índice plant-first em pending leaves justificado por RPC e confirmado pelo plano; demais quatro FKs sem índice adiadas, nenhum unused removido. Integridade antes/depois: 11 contadores zero, sem reparos. Transação de validação da revogação sob service_role foi revertida.
- NOTES passa a representar Meta por Pontos e XP separado; DEVLOG antigo e seis checkpoints marcados históricos. API recebe CSP restrita; SPA somente report-only, boot inline externalizado. Enforcement Web/PWA/Capacitor depende de validação real. **REWARDED ADS PROVIDER + SERVER VERIFICATION** permanece pendente, sem rewards fictícios.
- Gates: 380 testes cliente + 841 servidor; lint sem erros (5 warnings existentes), build, cap:sync, media/encoding/diff passaram. Navegador integrado indisponível; sem alegação de validação física Android/iOS.

## 2026-10-04

### Árvores, cenário e feedback de atividade

- Muda inicial refeita com caule verde curto e três folhas ovais com nervuras. Galhos agora derivam seu raio do trecho real do tronco, terminam dentro das copas e ficam compactos; copa final integrada elimina o galho superior isolado. Geometria conferida em renderizações isoladas dos oito estágios e testes de encaixe/framing; navegador integrado segue indisponível, sem validação visual no aparelho.
- Vagalumes usam halos leves à noite; abelha decorativa sai nesse horário e pássaros aparecem com intervalos durante o dia/entardecer. Folhas douradas no chão ganham brilho, ocultado junto da folha ao tocar com o rastelo. Movimentos ficam estáticos com reduced motion.
- Card Status da árvore fica entre Próximo marco e Histórico. Usa nome/taxa do catálogo real, Boost confirmado e capacidade do chão, com unidades adaptativas para futuras espécies. Broto Evolyn está configurado com 100 folhas geradas/dia, aproximadamente 4,17/h. Nenhuma mudança econômica ou migration.
- Atividade perde badge fixo de XP, mantendo pontos da Meta. Conclusão confirmada dispara valor real de XP acima do card pelo sistema de feedback existente; falha/zero XP não geram popup. Origem é recapturada após resposta para acompanhar o layout otimista, com fallback à origem inicial.
- Validações: 388 testes cliente + 835 servidor, lint sem erros (5 avisos existentes), build, mídia/encoding/diff e sincronização Capacitor Android/iOS/Web. Mudanças permanecem locais.

## 2026-10-02

### Feedback de rega e loading Evolyn

- O “+500 ml” duplicado era uma sombra sólida antiga, deslocada 3 px, herdada pelo CSS atual. Estilo conflitante removido; regressão insere as duas folhas CSS reais e confere `text-shadow: none`. Feedback de água permanece único e IDs são gerados fora do updater React.
- `loading_evolyn.lottie` passa a ser a arte padrão na abertura e nas cargas completas de páginas, incluindo Treino/Alimentação. JSON extraído fielmente para o player existente; pacote original e loaders anteriores preservados, com seletor único em `config/system-loading.ts`. Sem nova dependência de runtime.
- Fallback estático cobre download/chunk/DOM do player, falha e movimento reduzido. Tamanho responde à largura e altura da tela; dados prontos liberam a UI sem aguardar o ciclo da animação. Boot único mantém providers montados, evita status acessível duplicado, tem limite de 8 s e libera splash nativa após o primeiro paint React.
- Contrato antigo que proibia a camada visual de boot foi atualizado para a escolha pedida. Validação visual em navegador/aparelho segue pendente: lista do navegador integrado permanece vazia.
- Gates finais: 375 testes cliente + 825 servidor verdes; lint sem erros (5 avisos Fast Refresh existentes), build, `cap:sync` Android/iOS/Web, encoding e diff passaram. O teste de cascata habilita somente os dois imports CSS `?raw`; detector de encoding reconhece queries de URLs relativas. Sem migration/commit/push nesta tarefa.

### Revisão do caminho, novidades e jardim

- Card Progressão da Home acompanha a trilha com mini caminho, baú, capítulo e XP. Baús refeitos com corpo largo, tampa baixa arredondada e lateral alinhada; removida a faixa horizontal grossa que fazia a arte parecer presente. Arte SVG conferida isoladamente nas três paletas em 48/88 px. Capítulos usam setas e localizador flutuante, com retorno ao nível atual e reduced motion.
- Recompensas fixas da trilha reforçadas em cerca de 56% nas Folhas totais; marcos recebem mais moedas garantidas. Recibos antigos, versão da trilha, pools aleatórios e exigência de anúncio preservados; não há migration.
- Aviso de novidades desmontava sua própria caixa ao zerar o contador de não lidas. Modal agora permanece montado; regressões cobrem avisos locais/remotos e falha de conexão.
- Broto recebe folhas ovais mais largas e tronco contínuo. Grama fora da ilha e flores suspensas corrigidas pela ancoragem nos blocos reais. Cenário recebe colinas arredondadas em duas profundidades, nuvens, estrelas e iluminação por horário. Bounds e cores de partículas restaurados ao crescer/retomar a cena.
- Rastelo redesenhado com cabo de madeira, encaixe dourado, cabeça metálica e cinco dentes arredondados; arte compartilhada entre controle e cursor. Cursor maior, limitado em pixels, com a cabeça alinhada ao ponto real de coleta.
- Gates: lint sem erros (5 avisos Fast Refresh existentes), 352 testes cliente e 821 servidor verdes; build, encoding/diff e `cap:sync` Android/iOS/Web concluídos. Teste de fonte do card atualizado para o contrato de Link único e CTA decorativo. Alterações desta revisão permanecem locais.
- Validação visual em navegador/aparelho permanece pendente: lista de browsers vazia nesta sessão.

### Novo mapa do Caminho da evolução

- Referências oficiais de Trophy Road (Brawl Stars e Clash Royale) orientaram capítulos, marcos destacados e prévia ao tocar. Arte SVG original: ilha flutuante, portal, árvores arredondadas e baús teal/violeta/dourados.
- Mapa sinuoso dividido em trechos de 10 níveis, com cinco temas visuais, etapas de tamanho uniforme e inventário em modal. Layout amplo em duas colunas; telas pequenas mantêm navegação, áreas de toque de 44 px e detalhe com ação reservada e safe area.
- Coleta individual/global, recibos idempotentes, limite 250, foco vindo de level-up, celebração e reduced motion preservados. Guarda síncrona evita requests duplicadas; itens ocultos permanecem ocultos. Anúncios continuam explicitamente indisponíveis até integração real.
- 12 testes da página cobrem abertura, prévia sem coleta, foco/scroll lock, capítulos, destinos de level-up, último nível, nuvens, concorrência e coleta global. Conferência visual em navegador/aparelho permanece pendente: lista de browsers vazia nesta sessão. Não há alteração de schema ou migration neste redesenho.
- Gates gerais: lint sem erros (5 avisos Fast Refresh existentes), 339 testes cliente e 819 servidor verdes; build, encoding e `cap:sync` Android/iOS/Web concluídos.

### Intervalo personalizado de 90 minutos no Android

- Agenda civil verificada minuto a minuto: 08:00–20:00 gera 08:00, 09:30, 11:00, 12:30, 14:00, 15:30, 17:00 e 18:30. Editor exibe a janela real; o campo de horário principal anterior era ignorado no modo intervalo.
- SW/fallback pedem novo alerta ao substituir a notificação da ocorrência anterior. Push passa de urgência normal/TTL 2 min para alta/15 min. Isso corrige causas identificadas de silêncio/expiração, sem comprovar o comportamento no aparelho do usuário.
- Nativo permite entrega durante idle; patch versionado mantém essa política nos rearmes do plugin em dias seguintes. `getPending` omite a flag, por isso a comparação usa `extra` e migra alarmes antigos sem rearmar os atuais a cada foco.
- Conferência remota: 240 execuções/HTTP 200 sem timeout em 4 h. Histórico de `20261001053000_myplant_boost_v_home_reproducibility` reparado com CLI como aplicado: seu efeito já está incluído em `20261001171819`; executar o SQL antigo agora restauraria Boost gratuito 3×. Nenhuma função/recompensa foi regredida.
- Dry-run remoto final sem migrations pendentes. Lint sem erros (5 warnings existentes), 333 testes cliente + 819 servidor, build, `cap:sync`, encoding/diff e compilação Kotlin do plugin Android passaram. Entrega no aparelho e integração de anúncios seguem pendentes.

### Fechamento da revisão de Player e notificações

- Confirmação local usa endpoint autenticado ligado à RPC atômica, na fila de preferências. Arrays capturados durante a confirmação são ajustados sem reativar a ocorrência entregue; rearm explícito e troca de conta são preservados.
- Falha/offline mantém somente ID/horário da entrega por conta, com retry ao recuperar conexão ou voltar ao app; sem repetir a notificação. Confirmações obsoletas são descartadas após remoção/rearm.
- Gates locais: lint sem erros (5 avisos Fast Refresh existentes), 329 testes cliente + 813 servidor, build, `cap:sync` Android/iOS/Web, encoding e `git diff --check` verdes. Não houve commit/push nesta revisão; as duas migrations de 01/10 já estão aplicadas.
- Nova tentativa de validação visual encontrou lista de browsers vazia. Screenshots/aparelhos seguem pendentes. Anúncios recompensados dependem de provedor/SDK/IDs e verificação real; a indisponibilidade continua explícita.

## 2026-10-01

### Revisão de Player, MyPlant e notificações

- Música do Treino: cancelamento de avanços/crossfades assíncronos, mute consistente e recuperação de playlist totalmente bloqueada. Player concentra geometria em `player.css`, reserva controles e reorganiza demonstração/contador/pausa conforme a altura; tipografia segue Jakarta.
- MyPlant: Boost abreviado para “Usado”; marcos 10/20/30 mostram ícones de presente, sem moedas adicionais, e a Jornada mantém apenas os círculos coloridos de estado.
- Lembretes personalizados deixam de ser desativados por relógio vencido; fontes derivadas falhando não impedem a agenda pessoal. Fallback Web tem verificação periódica; nativo preserva alarmes atrasados e snooze. Dispatcher confirma todas as assinaturas elegíveis, com recibos para retries.
- Migrations `20261001221745_reminder_push_http_timeout.sql` e `20261001222528_acknowledge_personal_reminder_delivery.sql` aplicadas ao projeto Evolyn após smoke SQL local com rollback. Prazo HTTP passa a 30 s e confirmação usa lock/guarda da ocorrência sem reescrever preferências antigas. Primeiras nove respostas HTTP após o ajuste: 200, sem timeout; isso não comprova entrega em aparelho.
- Caminho da Evolução troca Premium por anúncios, preservando recibos e identificadores persistidos. Provedor/SDK/IDs e verificação real do vídeo ainda precisam ser definidos; UI informa indisponibilidade e o servidor não concede novos itens dessa trilha.
- Validação visual em aparelhos e screenshots permanece pendente: o navegador integrado não disponibiliza instância nesta sessão.

### Meta de Atividade separada do XP

- `activity_pontos_hoje` avança a Meta (atividade +20, Nota Rápida +5, teto 100); `activity_ganho_hoje` acumula XP apenas de Atividades + Notas Rápidas, até 500/dia.
- A migration `20261001171758_activity_meta_points_xp_separation.sql` atualiza as RPCs atômicas de conclusão, nota rápida e Presente Diário. Aplicada ao Supabase Evolyn Core Quest após smoke SQL local com rollback; o arquivo antes pendente foi alinhado ao timestamp atribuído pelo MCP, sem alterar seu SQL.

### Polimento de fluxos

- Setup de Treino e editor de Alimentação ocupam a tela abaixo da topbar. Boas-vindas MyPlant são persistidas por conta; idade e dias de cuidado têm leituras separadas.
- Boost gratuito passa a 2×/15 min. `20261001171819_myplant_boost_source_multiplier.sql` aplicada ao projeto confirmado; preserva boosts anteriores em 3× e prepara anúncio 3×/5 min, até 3/dia, restrito ao serviço e sem endpoint ativo até verificação real do vídeo.

## HISTÓRICO — registros até 2026-09-29

Os registros abaixo descrevem estados anteriores. Valores antigos de XP, Meta, Nota Rápida, componentes e desbloqueio do Presente Diário não são regras vigentes. Consulte **Fonte atual da economia** em `NOTES.md` e a migration `20261001171758_activity_meta_points_xp_separation.sql`.

## 2026-09-29

### Performance e carregamento

- Cursor trail/ripple global removidos; Lottie lazy, animações em loop e MyPlant pausados fora da tela; prewarm de celebração condicionado a evento.
- Notificações compartilham snapshots por conta: três retornos à aba passaram de 12 GETs derivados/3 loaders para zero dentro do TTL. Respostas antigas protegidas em Amigos/Ranking.
- Profiling em produção identificou retenção da LUT do Three e de projeções compartilhadas do Framer Motion. Corrigidas; 30 ciclos finais mantiveram DOM/listeners constantes após aquecimento e heap próximo de platô.
- Overflow de MyPlant/Admin a 768 px corrigido. Chunk principal caiu de 774,10 para aproximadamente 399 kB; 3D continua lazy. Detalhes, limitações e evidências locais em `EVOLYN_PERFORMANCE_CHECKPOINT.md`.

## 2026-09-28

### Admin Control Center

- Admin foi separado em Overview leve e abas carregadas sob demanda; Inbox, denúncias, usuários e avaliações agora usam paginação/contagens no servidor.
- A API de administração valida patches estritamente, aplica regras equivalentes em ban/unban, propaga erros de escrita e filtra metadata técnica da Inbox por allowlist, inclusive após mudança de status.
- QA Lab reutiliza os códigos e efeitos existentes, explica efeitos persistentes e mantém a chave de idempotência em retry. Nenhum código foi executado.
- Não houve migration nem alteração de dados. Gates: lint sem erros (5 warnings Fast Refresh conhecidos), 69 testes cliente, 731 servidor, build, `cap:sync` Android/iOS/Web e encoding verdes.
- Bundle inicial 774,10 kB minificado / 220,29 kB gzip, +0,58 kB sobre a última medição registrada; Admin e abas seguem em chunks lazy. Warnings de `MyPlantWorld` >500 kB, `eval` do lottie-web e import dinâmico inefetivo do Capacitor permanecem.
- QA visual autenticado e screenshots pendentes: runtime sem navegador disponível, lista integrada vazia e porta CDP local sem resposta; nenhum login foi contornado.

### MyPlant 3D Polish V4 (28/09/2026; visual QA pendente)

- Mantém a árvore procedural 3D e integra skins persistidas de árvore/terreno/folhas, personalização de frases e catálogo via cosméticos existentes; sem nova carteira ou recompensa client-side.
- Jardim recebeu controles game-like, hidratação, abas internas, Tree Lab visual apenas para admin, e atores 3D de abelha/borboleta/pólen/Folhas instanciadas. Tap e swipe compartilham coleta e origens do voo de recompensa; yaw retorna ao centro após soltar.
- Migration aditiva `20260928232228_myplant_v4_personalization.sql` aplicada no Supabase `Evolyn Core Quest`; migration list alinhada, dry-run final vazio e schema/constraints conferidos.
- Gates: 62 testes cliente e 721 servidor, lint sem erros (5 warnings Fast Refresh conhecidos), build, `cap:sync`, mídia, encoding, áudio e três audits de produção (zero vulnerabilidades) passaram. Main bundle 773.52 kB; MyPlantWorld 946.41 kB minificado / 252.76 kB gzip.
- Visual QA autenticado e screenshots não executados: runtime sem browser disponível; CDP/Vite/API locais indisponíveis. Revisão nos viewports 320/360/390/412/430/768/1440, em device e de INP real segue como follow-up antes de aprovação visual.

### V3 MyPlant world 3D (baseline; seção histórica, atualizada pela entrada V4 acima)

- A cena vetorial do MyPlant foi substituída por Three.js + React Three Fiber em chunk lazy, com topologia procedural determinística ligada ao `growth_day` (0–30), tronco low-poly, copa instanciada e ilha de grama blocky.
- Preserva backend/economia e interações DOM; o overlay de Folhas acompanha a base, o share captura um render target sob demanda e WebGL tem fallback/recuperação de contexto.
- Gates locais: lint sem erros (5 warnings Fast Refresh já existentes), 59 testes cliente e 719 servidor verdes, build verde, três auditorias com zero vulnerabilidades, mídia (27 mapeados / 24 arquivos / zero erros), integridade de áudio, encoding e `cap:sync` Android/iOS/Web verdes.
- Node 22.14 + Capacitor CLI 8.5.1 precisam de `--experimental-strip-types` para carregar `capacitor.config.ts`; os scripts `cap:sync`, `cap:android` e `cap:ios` passam essa flag sem alterar as configurações do app.
- Bundle antes/depois: chunk inicial passou de 775,07 kB / 220,48 kB gzip para 774,71 kB / 220,41 kB gzip. `MyPlantWorld` fica lazy em 933,59 kB / 249,34 kB gzip; continua emitindo aviso de chunk >500 kB. Persistem também avisos de `eval` no `lottie-web` e import dinâmico inefetivo de Capacitor.
- A aprovação visual está pendente: o browser integrado não disponibilizou navegador e `adb` não está instalado. Faltam screenshots/revisão de 320×568, 360×640, 360×800, 390×844, 412×915, 430×932, 768×1024 e 1440×900; estados de crescimento 0, 3, 6, 10, 15, 20 e 30; recuperação de contexto WebGL e verificação em dispositivo Android/iOS. Não marcar como visualmente validado até revisar esses itens.

### MyPlant hidratação UX + layout (local)

- Gap TopNavbar: AppLayout MyPlant usa só `pt-[var(--top-navbar-height)]` (sem +0.75/+1rem).
- BottomNav: `--bottom-nav-height: 5.25rem`; padding do workbench e regras `.myplant-route-active` evitam clipping/conteúdo atrás.
- Rega: `isPlantDailyWaterComplete` / `plantWaterDisplayPercent` — `growth_awarded` não bloqueia; HUD max 100%.
- Lembretes MyPlant param só na meta 100%; card renomeado para Hidratação.

### MyPlant workbench scroll + madeira nos cantos (local)

- O painel abaixo da planta prendia o gesto (`overflow: hidden` + `overscroll-behavior: contain`) e os cantos arredondados recortavam a madeira, deixando um vão.
- Scroll volta para a página. A madeira (`garden-panel-background.png`) é o fundo principal da rota; o workbench mantém os cantos arredondados e o vão mostra a madeira de trás.

### Atividades XP 20 / meta 100 (local)

- Pool `ACTIVITY_DAILY_XP_CAP = 100`; full `ACTIVITY_XP_FULL = 20` (mínimo 10). Presente Diário desbloqueia em 100.
- Migration `20260915171654_activity_xp_20_cap_100.sql` atualiza `complete_activity_atomic`, claims do gift e código QA `meta`.

### MyPlant visual + boot one-shot (local, sem commit)

- Jardim reconstruído como cena contínua, com planta/vaso maiores, superfície ilustrada responsiva, HUD compacto, rega em gota sem anéis e workbench sem vazio estrutural.
- Folhas passivas usam uma sprite por 5 Folhas reais e encerram a queda por `animationend`; coleção e personalização usam loader contextual.
- O splash global é exclusivo do início do documento e não retorna em navegação/refetch; Vitest + Testing Library cobrem boot e folhas no cliente.

- Smoke 0.8.0: `getNotifications()` pendente no browser de automação bloqueava `bootstrap()` antes do `createRoot` → recovery do shell (~12s).
- Fix: cleanup fire-and-forget após mount + soft timeout em `clearDeliveredSystemNotifications`. CI/deploy do 0.8.0 estavam verdes; o `exit_code:1` do watcher era só `vercel project ls --yes` (CLI 59).

### Boot splash redesenhado (local, sem commit)

- Backgrounds fornecidos em `client/public/media/boot/` (default + Halloween).
- Barra de progresso por milestones reais (auth → dataReady); Halloween 24/10–01/11 SP.
- `opening.mp3` continua sem hook.

### SFX de eventos Evolyn (local, sem commit)

- MP3s em `client/public/media/sounds/events/`; slots no sound engine existente (`event-assets.ts` + helpers em `engine.ts`).
- Hooks: Level Up, streak_up, Frozen, gift opening, MyPlant growth, water hold 1.5s. `opening.mp3` / `animated-music.mp3` versionados sem hook.
- `frozen-streak-sound.mp3` substituído por áudio **original Evolyn** (SampleFocus removido).

### Caminho da Evolução — redesign UI (local, sem commit)

- Trilha `/progresso/niveis` redesenhada (hero, gifts, Mega Plant a cada 5, glow claimable, modal Level Pass no lugar do painel Pass).
- Economia leve de Folhas douradas em `buildEconomyItems`; snapshot atualizado. Bottom nav oculto em `min-width: 768px`.
- Compra do Pass continua stub honesto. Sem migration / push / deploy nesta entrega.

### MyPlant V3 — vertical slice jogável

- Substituída a página provisória por jardim persistente com hidratação por hold, evolução D0–D7, progresso de 30 dias e Folhas passivas.
- Adicionados endpoints autenticados e migration transacional/idempotente, integrados ao Dia Ativo e à carteira de Folhas existente.
- Criada composição modular de vaso/corpo/face SVG, reações leves, reduced motion, snapshot local somente para fallback de leitura e música ambiente exclusiva da página.
- As 13 faixas foram organizadas em `client/public/media/myplant/music/`; os bodies e potes canônicos continuam bloqueados até que os arquivos raster originais aprovados sejam montados no workspace.

---

## 2026-09-12

### Rodada 0.5.0 — Treino/Atividades polish + Nutrição 2.0

- Treino: bordas/surface de Jornada de Core, Intensidade e Sequência alinhadas aos cards botânicos.
- Meta diária: Gift não fica claimable enquanto `/daily-gift/status` não resolve (`resolveDailyGiftReadyState`); barra reserva espaço quando Gift ready.
- Atividades: CTA “Nova atividade” mint; Lembretes com dropdown Filtros + badge + limpar.
- Holds isométricos (plank/side-plank/hollow-hold/v-hold): PNGs reais reaproveitados do commit `178e11c` (`chore/exercise-media-assets`), renomeados por slug e otimizados 640×480; placeholder removido.
- Som do sistema: `unlockAudioContext()` await no preview (1 toque em PWA).
- Nutrição 2.0: progresso de refeições + 100 Folhas; plano recomendado pin/swap; import PDF/TXT com revisão; catálogo FRUTAS/práticos; polish visual/tabs.

## 2026-09-08

### Retry resumível e feedback econômico

- Retry de Activity passou a reconciliar Dia Ativo, conclusão de rotina e Presente Diário a partir do log persistido, inclusive ao atravessar a meia-noite de São Paulo.
- Meta diária descarta o override local na troca de dia/background; eventos carregam `dayKey` para impedir que resposta antiga reabra o presente.
- A carteira usa `balanceAfter` autoritativo com transição curta, fallback direto em movimento reduzido e proteção contra respostas de débito fora de ordem.
- Teste de paridade protege preços de sons e recompensas dos códigos públicos que estão fixados na RPC SQL publicada.

## 2026-09-07

### Economy 2.0 + Daily Gift + polish (rodada grande)

- Pool atividades/checks = 250 XP/dia (full 25, mínimo 10, check nota 1); treino 100 XP 1×/dia fora do pool; quests/gift fora do pool.
- Presente Diário: `daily_reward_claims`, claim idempotente, RNG server-only; UI `DailyXpMetaCard` + `DailyGiftOverlay`.
- Missões: 2 mensais (1 nutrition se setup); filtros Diárias/Semanais/Mensais; `HomeQuestTeaser` via `featured_quest` no `/day`.
- Core: cards intensidade ambient; sliders por intensidade real (descanso invertido); Jornada de Core; pre-workout; victory compacta.
- Nutrition wizard/nav/recomendações determinísticas; foods polish migration.
- Inbox no Perfil; TransientRewardHud; streak ~5s; RoutineRunner mint; borda Equilíbrio neutra.

Adiados / futuro: partículas Folhas voando até pill; ciclo pós-30 da Jornada; achievement de consistência gift (não RNG).

## 2026-09-04

### Alimentação 2.0 + Core polish + plataforma

- Nutrition: wizard obrigatório, tabs Hoje/Receitas/Progresso, recipes (migration nova), meal reminders derivados, skeleton.
- Quests/achievements de nutrição; active day `nutrition` (sem XP por log).
- Core: intro Lottie `monte-seu-ritmo`, sliders energéticos, sons free extras.
- Admin support_messages; DaySummary contraste; LevelUp sem double sound.
- Adiados: foto/barcode IA; ownership de e-mail / Supabase Auth.

### Rotinas + Treino 3.0 + tela branca

- Health derivado Activity↔Routine (`resolveRoutineHealth`); Runner/editor/arquivadas; archive sem `confirm` + Desfazer; Day Guide só healthy; reminders ignoram item arquivado.
- Lazy: `lazyWithRecovery` + `RouteErrorBoundary` + fallback de rota visível (chunk mismatch ≠ banner de versão).
- Treino: initial vs background load; intensidade vertical; Personalizado → wizard custom; Lottie `monte-sua-semana`; Foco da sessão; hover glass só com pointer fino.

### UX hotfix atividades / missões / lembretes

- Rotina e NextUp: namespaces `routine-card*` / `next-up-card*` (não reutilizar `activity-quick-card` estrutural).
- Missões: `touch-action: pan-x pan-y` + `data-no-nav-swipe`; skeleton/error; snap `proximity`.
- Details X; Quick Notes papel; delete lembrete com confirmação + skip local.

### Settings áudio + haptic de Activity

- Áudio: PATCH parcial (`som_habilitado`/`sfx_volume` only) + coalesce serial; flush de volume no unmount via refs.
- RoutineRunner: um haptic (imediato); após API só XP/som/toast.

### Alimentação (nutrição)

- Domínio novo: `/alimentacao` no primary nav (Perfil só via avatar).
- Tabelas `nutrition_*` / `foods` / `food_logs` / `weight_logs`; API `/api/nutrition/*`.
- Meta manual/estimada; catálogo BR; alimentos do usuário; peso + sparkline; sem XP por alimento.

### Settings 2.0 + feedback pós-#57

- `silentFeedback` volta a silenciar XP/som/toast/haptic (RoutineRunner é dono); Today usa `suppressHaptic`.
- `groupOccurrences` classifica Agora/Mais tarde com minutos SP (`getMinutesOfDaySaoPaulo`).
- Restore/Undo reinsere por `sort_order`; busca Hoje usa `foldText` (sem acento).
- Settings: superfície única + rows; áudio autosave (toggle imediato, volume debounce ~650ms); denied Web/Native com copy correta; About com “Verificar atualizações”.

### Atividades 3.0 — interação mobile

- Catálogo de criação: oculta Respiração/Yoga/Cuidados (`offerInCreate: false`); legado continua via `findActivityTemplate`.
- Matching: `suggestActivityTemplates` (máx. 3) + aliases/frases; Modal `autoFocus={false}` em criar/detalhes.
- Swipe: direita concluir / esquerda arquivar + Desfazer (`POST /activities/:id/restore`); hint one-shot; optimistic complete.
- Notas rápidas recolhíveis (badge = pendentes); abas: estado local + skip sync URL (fim do flicker).

### Core hardening (quests, claim, progression)

- Missões: `quest_assignments` persiste 3/2/1 por período SP; claim só do conjunto atribuído; `claim_quest_reward` atômico (XP+mark).
- Progresso: `scheduledActivityCompletedToday` / `scheduledRoutineCompletedToday`; metas mensais alcançáveis.
- Activities: complete devolve feedback imediato + Level Up/conquistas/streak via `emitProgressionFeedback`; refetch em background.
- Celebrações full-screen: fila única (streak → level → cosmetic). Lottie fire-streak/rotina-check com prewarm; `treino-check.json` removido (asset morto).
- Ranking: filtro único (guest/NPC/admin oculto); `/me` com `rank: null` se admin oculto.
- Notif skip: cooldown 14d; denied não abre settings sozinho.
- Release artifacts: `version.json` e `app-release.ts` gerados no build (gitignore); stub + `ensure-app-release.mjs`.

### Celebrações, Streak cinema, PWA Welcome e Perfil

- Rotina: `RoutineCompleteScreen` com `rotina-check.json` (lazy); sem `WorkoutVictoryScreen`; celebração só na transição incompleta→completa da sessão.
- Streak Home: overlay cinemático com `fire-streak.json` (~2s, sem dismiss); Frozen permanece separado.
- Card Streak Home: dormido vs aceso via `diaAtivo`; card tempo → “Essa semana”.
- Perfil: remove `AchievementsPreview`; streak sem sufixo `d`.
- Welcome: CTA instalar via `PwaInstallContext` + cooldown local.
- Level up: overlay mais curto (~3s), número protagonista, glow âmbar.

### Limpeza comunidade + progresso

- Ranking só global; seed NPC removido; limpeza one-off do banco (preservada 1 conta).
- Rotinas com feedback otimista; /recordes; busca/filtros em Hoje; DaySummary por horário SP. Os códigos auxiliares de desenvolvimento foram removidos do fluxo público.
- Settings/About/Gift polish; boot phrases; gráfico Evolução; missões board swipe.

### Rotinas 2.0, Missões, notificações e Treino

- Criar rotina: wizard 3 etapas (montar → agenda opcional → revisão + frase de sucesso). Editar: abas Rotina/Agenda sem celebração.
- Rotinas arquivadas: listagem sob demanda + restore (`GET /routines?archived=1`, `POST /routines/:id/restore`). Sem hard delete.
- `/atividades`: aba volta para `Hoje` ao sair da página (`usePageTab`); `?tab=insights` alias de Missões.
- Missões personalizadas determinísticas (`userId + periodKey`, SP): 3 diárias / 2 semanais / 1 mensal (`MYYYY-MM`). Pool em `shared/quests/catalog.ts`. XP fora do teto preservado. Claim chama `emitXpEarned`.
- Notificações: `NotificationPermissionContext` + gate em lembretes; etapa no onboarding; Settings revalida no foreground.
- Treino: “Intensidade do plano” (leve/moderado/evolyn/custom) via `ab_training_profile_v2`; UI global de esquemas de reps da Personalização avançada ocultada. Plano de Core: scroll do passo final + lesgo em loop.

---

## 2026-09-03

### Atualização PWA (release vs build)

- `AppUpdateProvider` + `version.json` + build embutido. UI de update só quando `version` remota > local. Build id só diagnóstico.
- Detalhes em `NOTES.md` → “Atualização do app (PWA)”.

### Streak, economia e feedback transacional

- Dia Ativo passou a informar criação real versus nova fonte; repetições e ações concorrentes no mesmo dia não duplicam celebração.
- Frozen Streak e gastos de Folhas em Loja/recuperação foram movidos para RPCs idempotentes com lock do perfil.
- Atividades mantêm o mesmo `client_completion_id` durante retry, revalidam no foreground e preservam conclusões confirmadas contra respostas antigas.
- Meta diária recebe o XP autoritativo imediatamente; débitos de Folhas animam na navbar e respeitam movimento reduzido.

### Experiência de entrada (Welcome / Login / Cadastro)

- Welcome full-screen com símbolo Evolyn animado; login e cadastro em sheet sobre a mesma cena (`/welcome`, `/login`, `/register`).
- Sessão sempre persistida; cadastro autentica com o `AuthResponse` e vai ao onboarding. Guest removido.
- Boot overlay cobre a hidratação para não piscar Welcome quando já existe token.

### Assistente do Dia, Rotinas e UX

- Guia "A seguir" (`buildDayGuide`) substitui o `next_up` de ordem fixa. Quick Actions da Home foram removidas.
- Frozen: celebração mostra `preserved_streak`; ação válida no mesmo fluxo pode seguir com 10 → 11.
- Rotinas: agenda opcional, horário/lembrete por item, isolamento de execução por `routine_id`, vitória só na conclusão real.
- Lembretes: prévia no topo é o editor; sem autofocus. Derivados de rotina/item reutilizam Web Push/cron/native com IDs `routine:` / `routine-item:`.
- Cards Streak/Tempo centralizados com ambient CSS leve. Sidebar desktop com pill emerald (sem moldura preta dupla).
- Momentum usa hora de SP. WeekStrip = 7 dias; retrospectiva = Seg–Dom.

### Playful 2.0

- Superfícies contextuais (treino/rotina/streak/XP/conquista) em `client/src/styles/surfaces.css`.
- Lembretes viraram rota `/lembretes`; som de notificação personalizado foi removido (campo legado ignorado).
- Missões (`quest_claims`) pagam XP fora do teto diário de ações, com orçamento fixo do catálogo.
- `GET /api/day` ganhou `momentum` e `week_retro` (janela de 14 dias).

---

### Rotina, Dia Ativo e Home 2.0

- `active_days` é a fonte do Streak. Toda ação diária válida passa por `recordValidDailyAction`.
- Atividades e rotinas saíram de `preferencias` para tabelas `activities`, `routines`, `routine_items`, `activity_logs`.
- Home passou a ser dashboard do dia (`GET /api/day`). Equilíbrio do core foi para Treino.
- Perfil: seções Evolução e Corpo; Definição em disclosure; `objetivo` não é editado quando existe `ab_training_profile_v2`.
- Recompensa de atividade: XP na primeira conclusão do dia (até 4 distintas), sem Folhas ilimitadas.
- Lembretes de atividade são derivados (`deriveActivityReminders`), não copiados para `lembretes_personalizados`.
- Fuso oficial do Dia Ativo permanece `America/Sao_Paulo`.

---

## 2026-09-01

### Organização e limpeza do projeto

- A documentação interna foi padronizada em `docs/internal/` para evitar a falsa impressão de que uma pasta chamada `private` seria confidencial em um repositório público.
- Assets oficiais da identidade passam a usar `docs/internal/logos-icons/` como fonte de verdade.
- O snapshot da antiga experiência RPG/AFK foi removido após a limpeza do runtime; o histórico permanece recuperável pelo Git.
- `NOTES.md` passa a registrar apenas decisões técnicas ativas e riscos relevantes.
- README e guia do usuário foram alinhados à identidade Evolyn, ao domínio atual e à nomenclatura **Treino**.

### Auditoria do produto atual

- A campanha narrativa, páginas de livro, feed, inventário visual e código RPG que ainda alcançavam o runtime foram removidos.
- A página pública passou de Missão/Construtor para **Treino**, com `/treino` canônica e redirecionamento de `/construtor`.
- Componentes, hooks, services, endpoints, testes e assets sem consumidor foram removidos após cruzamento de referências e análise estática.
- Contextos e hooks React foram separados para preservar Fast Refresh e reduzir exports mistos.
- Branding, metadata, PWA e ícones nativos foram sincronizados a partir da fonte oficial.
- A URL da API ficou configurável para builds nativos e o CORS do servidor passou a usar uma lista explícita de origens.
- Identificadores persistidos antigos continuam apenas onde a compatibilidade com contas, eventos e respostas existentes exige.

---

## Regras

Registrar aqui quando houver:

- mudança estrutural importante;
- decisão relevante para continuidade;
- bug difícil cuja causa vale preservar;
- pendência real criada durante uma tarefa;
- migration que exige contexto adicional;
- alteração relevante de arquitetura ou fluxo.

Não registrar:

- cada pequeno ajuste visual;
- lista completa de arquivos modificados;
- commits individuais;
- checks passando a cada tarefa;
- detalhes óbvios no código;
- bugs triviais já resolvidos.

Compacte ou remova informações antigas quando deixarem de ser úteis.
