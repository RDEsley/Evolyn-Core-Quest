# Evolyn — Design polish checkpoint

> HISTORICO: snapshot da rodada indicada, nao fonte de regras vigentes de economia. Consulte a secao Fonte atual da economia em `NOTES.md` antes de implementar XP, Pontos da Meta ou Presente Diario.

## Etapa A — baseline e reprodução

- Data da revisão: 2026-09-23.
- Branch: `feat/core-trustworthy-flows`.
- HEAD: `cb388c5fb353bb2e4f32442a1a498f2eb39d98b9`.
- Base citada no prompt: `af81187296480a65c74d7bfaf2050af75472bb9a`; não há diff de arquivos entre essa base e o HEAD atual.
- Árvore de trabalho antes da tarefa: limpa.
- Ambiente disponível: Windows, PowerShell, Node/npm locais; nenhum dispositivo ou simulador informado.
- Viewports previstos pela revisão: 320×568, 360×800, 390×844, 430×932, 844×390, 767/768/769×1024 e 1440×900.
- Sessão QA: não confirmada. Não foram criados registros nem alterados dados/preferências.
- Navegador integrado solicitado pelo fluxo da revisão: indisponível; na tentativa inicial `agent.browsers.list()` retornou lista vazia. Em 23/09/2026, a reconexão do runtime também não encontrou browser (`No browser is available`). Nenhum screenshot real foi obtido. A reprodução visual autenticada fica bloqueada pelo ambiente, não presumida.
- O inventário abaixo é uma triagem estática no HEAD. “Confirmado no código” não significa reprodução visual.

| ID | Prioridade | Rota/estado a reproduzir | Evidência atual / fonte | Situação inicial |
|---|---|---|---|---|
| D01 | P1 | Cards em Início, Treino, Atividades, Alimentação | `.game-app .glass-card` redefinido em `styles/surfaces.css` após o contrato neutro de `base.css`; comparar com modificadores ilustrativos | confirmado no código; visual bloqueado |
| D02 | P1 | Abas de Atividades, Treino e páginas secundárias | `product-polish.css` e `surfaces.css` redefinem `.game-tab`; Alimentação possui `.nutrition-tabs` independente | confirmado no código; visual bloqueado |
| D03 | P1 | Início/Atividades/Alimentação e fim de página | `AppLayout` reserva 7rem; Atividades e Nutrição também usam `pb-24`; Treino `pb-44` | confirmado no código; alcance final não reproduzido |
| D04 | P1 | Treino com CTA fixo + bottom nav | `builder.css` define offset próprio; comparar com altura real/token da nav | pendente inspeção precisa |
| D05 | P0 | Qualquer modal com navbar/sidebar visível | `navbar.css`/`myplant.css` atribuem camadas próprias; overlays em `auth.css`/`modals.css` | risco confirmado no código; interação visual bloqueada |
| D06 | P0 | Receita/composer extenso, paisagem, teclado | `Modal.tsx`, `modals.css` e modais de Nutrição | pendente inspeção estrutural completa |
| D07 | P0 | modal empilhado, `disableDismiss`, foco e scroll | handler retorna antes de Tab; cada instância guarda/restaura `body.style.overflow` individualmente | confirmado no código |
| D08 | P1 | Composer, resultados, cesta e revisão de importação | limites independentes de altura/scroll em `nutrition.css` | risco; coexistência depende do fluxo |
| D09 | P1 | Preview de lembrete, som, agenda de rotina | áreas usam políticas distintas e `.game-scroll-y` oculta a barra | confirmado no código; runtime bloqueado |
| D10 | P1 | Grupos horizontais com setas | `base.css` muda padding do próprio scroller por classes de overflow | confirmado no código; salto não reproduzido |
| D11 | P1 | Navegação horizontal com redução de movimento | hook usa `behavior: 'smooth'` | confirmar na leitura do hook |
| D12 | P1 | MyPlant em 320–370 px | `myplant.css` usa texto de 0,42–0,61rem no HUD; regra mobile indicada no inventário precisa ser localizada no HEAD | confirmado em parte; viewport bloqueado |
| D13 | P1 | Cards com valores/nomes longos | `theme.css` reduz `.stat-number` conforme comprimento | pendente inspeção precisa |
| D14 | P1 | Alimentação: fechar, porção, pin | dimensões específicas em `nutrition.css` abaixo do alvo de produto de 44px | pendente inspeção precisa |
| D15 | P1 | Foco por superfícies e conteúdo recortado | estilos de foco distribuídos; contraste/composição não medidos | visual bloqueado |
| D16 | P1 | Texto branco sobre primário gradiente | requer amostrar/computar todos os stops sob texto | não verificado |
| D17 | P1 | Movimento reduzido | regras CSS vêm de múltiplas folhas; estado computed não disponível sem browser | não verificado em runtime |
| D18 | P2 | Navegação entre rotas/loading | `AppLayout` mantém espera de 620ms para liberar indicadores e transição de 280ms | confirmado no código |
| D19 | P1 | Treino: recomendação e fila/configuração | cartão da sessão e `TrainPresetSection` podem repetir resumo | pendente leitura atual e runtime |
| D20 | P1 | Alimentação: cascade | regras `.nutrition-tabs` e acabamento estão em `home-polish.css` e `nutrition.css` | confirmado no código |
| D21 | P1 | Abas acessíveis/teclado | `ActivitiesPage` usa botões visuais sem contrato completo; verificar semântica e preservação de URL | confirmado parcialmente |
| D22 | P1 | Toast durante Treino/edição | `GameToast` especializa apenas `/player`; offset/camadas precisam ser conferidos | pendente inspeção CSS |
| D23 | P2 | Pesos e variantes tipográficas | import Plus Jakarta Sans solicita 400–800; folhas usam pesos acima de 800 | confirmado no código; entrega real não medida |
| D24 | P1 | Loading em páginas e viewport dinâmica | shell mistura `min-h-screen`; loader e cenas têm alturas próprias | confirmado parcialmente |

### Capturas de referência

Nenhuma captura: navegador indisponível e sessão autenticada não confirmada. Não substituir por mock como evidência da jornada real. Capturas posteriores devem informar rota, estado, viewport e se usam fixture isolada.

## Etapa B — fundação

**Implementação:** contrato neutro para `.glass-card` / `.glass-panel` / `.app-surface`; geometria compacta e estados consistentes para abas; camadas nomeadas; shell e espaços de rolagem revistos; modais limitados pelo viewport dinâmico e com scroll; gestão de foco/scroll em pilha; scroll horizontal sem alterar a geometria medida pelo hook; respeito a movimento reduzido; alvo de foco opaco; textos longos e controles de 44px; HUD do MyPlant mais legível até 380px.

**Validação da etapa:** `git diff --check` e build passaram. Os testes de regressão de `Modal` (Tab com dismiss desabilitado e fechamento fora de ordem) foram acrescentados na etapa C e passaram no gate final junto aos testes de tabs. Não houve navegador para validar stacking, clipping, computed styles ou rolagem real; essas partes não são declaradas visualmente aprovadas.

## Etapa C — revisão área por área

- **Treino/player:** removido o resumo de preset que duplicava a recomendação principal; o cartão superior agora concentra sessão selecionada, duração/nível/equipamento, prévia compacta, adaptação e troca. Mantidos seleção, fila e fluxos atuais. Toast recebe classe contextual de Treino. A retomada/player não foi executada em sessão autenticada.
- **Atividades/Lembretes:** removido padding inferior duplicado de Atividades/Lembretes. Mantidos rotas e contratos atuais; áreas roláveis de prévia/som usam scrollbar fina, overscroll contido e gutter estável.
- **Alimentação:** tabs entram no componente compartilhado; estilos de tabs consolidados em `nutrition.css`; IDs e estado de abas preservados. Composer, fechar/remover, porções, favorito/pin e ações receberam alvos maiores. Lista de resultados tem área rolável delimitada; cesta deixou de criar uma segunda rolagem interna fixa. Registro, repetição e fluxos autenticados não foram exercitados no navegador.
- **MyPlant:** cena, assets e composição foram preservados. HUD estreito, controles de meta hídrica, labels e inputs foram reorganizados/aumentados no CSS; o viewport real de 320–370px não foi inspecionado.
- **Secundárias:** removido padding redundante em Configurações; base preparada para viewport dinâmico e loader menor. Sem navegação visual autenticada.
- **Achado adicional D25:** cesta e lista alimentar podiam empilhar limites de altura/rolagens no mesmo fluxo do seletor; CSS foi simplificado para manter os resultados como área delimitada e a cesta com altura natural. Coexistência visual continua sem reprodução.

## Etapa D — segunda passagem independente

**Revisão estática feita** nos fluxos alterados e nos diffs de shell, modais, abas, Treino, Alimentação, MyPlant e superfícies. Casos de modal e navegação por teclado das tabs ganharam testes unitários. **Passagem visual independente bloqueada:** não há browser disponível neste ambiente, conta de QA confirmada, screenshot ou dispositivo. Assim, não foram executadas segunda passagem por caminhos de erro/loading, viewport/zoom, teste de teclado no navegador, nem conferência de screenshots. Nenhum dado real foi criado ou alterado.

## Etapa E — gates e entrega local

- `npm run lint`: passou, zero erros; 5 warnings Fast Refresh preexistentes/conhecidos.
- `npm test`: passou — cliente 30 testes / 11 arquivos; servidor 709 testes / 91 arquivos.
- `npm run build`: passou — build Vite do cliente e TypeScript do servidor.
- Avisos do build: chunk principal JavaScript ~775,6 kB minificado (>500 kB); `eval` em `lottie-web`; import dinâmico de `@capacitor/app` inefetivo por também existir import estático.
- `git diff --check`: passou; Git avisou que `myplant.css` terá conversão CRLF→LF no próximo toque. Sem erro de whitespace.
- Contraste dos stops do gradiente branco/primário calculado localmente: ~5,14:1 e ~7,12:1; hover ~6,46:1 e ~8,81:1. É cálculo dos stops sólidos, não medição de cada pixel/renderização.
- INP real, fontes efetivamente carregadas, console/API, screenshot comparativo, navegadores/plataformas e dispositivos não foram medidos. `cap:sync` não foi necessário: nenhuma integração nativa foi alterada.
- Nenhuma migration, deploy, release, versão, commit ou push nesta tarefa.

## Matriz D01–D25 após implementação

“Alterado; build/teste” descreve evidência estática/unitária, não aprovação visual. Só D07, D21 e a navegação de tabs de D02 possuem cobertura de interação unitária direta; o restante precisa da verificação indicada.

| ID | Estado nesta rodada | Limite da evidência / follow-up |
|---|---|---|
| D01 | Contrato de superfície neutro alterado | Comparar aparência e modificadores no navegador. |
| D02 | Geometria consolidada; tabs cobertas por teste | Ver estados, dimensões e foco em telas reais. |
| D03 | Padding duplicado removido | Percorrer o fim de cada rota e conferir nav/scroll. |
| D04 | Offset da shelf usa token de navegação | Ver sobreposição/distância em mobile e desktop. |
| D05 | Tokens de camada e modal acima da navegação | Confirmar overlay e ausência de clique/foco no fundo no browser. |
| D06 | Altura dinâmica e scroll de modal implementados | Testar receita/composer, paisagem e teclado real. |
| D07 | Pilha, trap e lock corrigidos; 2 testes unitários | Testar combinações adicionais e leitores de tela. |
| D08 | Scroll da cesta/resultados simplificado | Verificar todas as etapas do diálogo em runtime. |
| D09 | Política de scrollbar/overscroll aproximada entre listas | Conferir alturas e barras nas telas de lembrete/som/rotina. |
| D10 | Hook não depende mais de padding que altera o próprio conteúdo | Verificar setas, primeiro/último item e foco após scroll. |
| D11 | Hook respeita reduced motion e modo mínimo | Computed behavior depende de browser; não aferido. |
| D12 | HUD e controles estreitos aumentados/reorganizados | Capturar MyPlant em 320, 360 e 370px. |
| D13 | Valor longo mantém piso de 16px e pode quebrar linha | Inspecionar valores reais/extremos em cada card. |
| D14 | Controles específicos selecionados passaram a 44px | Auditoria visual completa de todos os controles pendente. |
| D15 | Ring de foco opaco compartilhado e estados locais | Contraste/clipping da composição não medidos no browser. |
| D16 | Stops do CTA escurecidos; contraste calculado >5:1 | Renderização e outros botões/fundos não foram amostrados. |
| D17 | Regras reduced-motion ampliadas e hook/PageLoader ajustados | `computed animation` não inspecionado em runtime. |
| D18 | Espera de 620ms removida; entrada em 160ms | Percepção/jank entre rotas não medidos. |
| D19 | Resumo redundante do preset removido | Executar selecionar/trocar/adaptar/retomar em sessão QA. |
| D20 | CSS das tabs removido de `home-polish.css` e posto em `nutrition.css` | Outras responsabilidades de Alimentação não foram integralmente relocadas. |
| D21 | Componente compartilhado com ARIA/teclado; teste unitário | Verificar URL/estado e tecnologia assistiva em navegador. |
| D22 | Toast ganha classe contextual de Treino e camada comum | Ver ação/desfazer longo sem cobrir shelf/campo. |
| D23 | Alguns tamanhos mínimos de texto ajustados | Peso efetivamente carregado/fallback não medido no browser. |
| D24 | 100dvh com fallback; loader compacto e reduced-motion | Conferir rotação, barra de endereço e rolagem residual. |
| D25 | Cesta/lista com menos rolagens concorrentes | Validar combinação completa do seletor no browser. |

### Capturas e status final

Capturas antes/depois: **nenhuma**; Browser integrado indisponível (`agent.browsers.list()` vazio e nova seleção retornou `No browser is available`), sessão autenticada não confirmada. Não foi produzido mock como substituto de evidência real. As viewports listadas na Etapa A seguem pendentes.

**Resultado:** implementação de polimento e gates locais concluídos; revisão visual ponta a ponta permanece **bloqueada pelo ambiente**. Próximo passo para encerrar validação: disponibilizar browser integrado e sessão de QA com dados sintéticos, então executar as rotas/estados e viewports desta matriz, salvar e inspecionar screenshots e atualizar os itens não confirmados.

## Continuação em 23/09/2026 — branch e tentativa de revisão local

- Estado local protegido com `git stash push --include-untracked`; o stash `design polish checkpoint before rebase onto origin-main` foi mantido como cópia de segurança.
- `origin/main` atualizado em `af81187296480a65c74d7bfaf2050af75472bb9a` (merge da PR #87). Os commits `69ce3e9` e `cb388c5` da antiga branch são ancestrais de `origin/main`.
- Criada `feat/design-polish-consistency` diretamente sobre `origin/main`; alterações e arquivos novos do polimento reaplicados sem conflito. `HEAD` da branch começa em `af81187`.
- Browser integrado continua indisponível (`No browser is available`). Chrome local 153.0.8010.53 foi iniciado com perfil isolado via DevTools; Playwright não está instalado neste checkout.
- Dev server somente do client iniciou em `http://127.0.0.1:5173/`, sem iniciar API, carregar credenciais do servidor ou conectar a dados reais. No viewport 390×844, as cinco rotas `/, /atividades, /treino, /myplant, /alimentacao` foram solicitadas; todas redirecionaram para `/welcome`. Isso confirma a proteção de rota neste ambiente, não valida o layout das páginas internas.
- As chaves `E2E_QA_*` não estão presentes nos arquivos `.env` / `server/.env` (foram verificados apenas nomes das chaves, sem ler nem exibir valores). Nenhuma sessão QA autorizada está disponível. Não houve bypass de auth, screenshots de páginas internas ou alteração de dados.
- Permanecem sem validação visual as cinco páginas e seus estados autenticados: Home, Atividades, Treino/player/retomada, MyPlant e Alimentação; rolagem/barras, navegação/áreas clicáveis, modais e foco por teclado, zoom de texto, movimento reduzido, estados vazios/loading e comportamento responsivo nos viewports 320, 390, 430, 768 e 1440 px. Os testes unitários de modal/tabs não substituem essa revisão.
- Build comparativo isolado, `origin/main` (`af81187`) versus branch com polimento: chunk principal JS 773,76 → 775,75 kB (+1,99 kB; +0,26%); gzip 220,43 → 220,93 kB (+0,50 kB; +0,23%). CSS principal 631,68 → 634,75 kB (+3,07 kB; +0,49%); gzip 116,12 → 116,93 kB (+0,81 kB; +0,70%). Chunk de Treino caiu 45,59 → 42,90 kB; Alimentação 106,48 → 107,34 kB; Atividades 87,88 → 88,09 kB. O alerta de chunk >500 kB permanece; isso é separado dos avisos de `eval` no lottie-web e import dinâmico inefetivo do Capacitor, ambos observados também no build base.
- Gates repetidos nesta branch sobre `origin/main`: lint passou (5 warnings Fast Refresh), testes passaram (30 client / 709 server; media 27 mapeados, 24 arquivos, 0 erros), build client/server passou. `git diff --check` passou com aviso de normalização CRLF em `myplant.css`. `cap:sync` não se aplica, pois não houve alteração nativa.

## Continuação de autenticação e revisão visual — 23/09/2026

- Mantive `stash@{0}` como cópia de segurança. A branch ativa é `feat/design-polish-consistency`, baseada em `af81187296480a65c74d7bfaf2050af75472bb9`; as alterações A–E continuam reaplicadas e sem commit.
- A autenticação do produto é própria: o client chama login/cadastro da API Express (`client/src/context/AuthContext.tsx`, `server/src/routes/auth.ts`) e guarda o token Evolyn. Não é login Supabase Auth. Rotas protegidas redirecionam para `/welcome`; não usei bypass.
- A API precisa de Supabase/Postgres para os perfis e dados. Não li valores de `.env`, não iniciei a API com o `.env` existente e não usei credenciais remotas. Uma conta QA poderia ser criada pelo fluxo normal de `/register` apenas depois de a API apontar para um banco descartável; não foi criada.
- Docker Desktop iniciou (engine 29.6.2). A stack local já existente, projeto `Fate_Eight`, ocupa as portas Supabase padrão e foi deixada intacta. Preparei uma cópia temporária, fora do repositório, das 83 migrations, com project id `evolyn-design-review-20260923`, portas 55320–55327 e seed desabilitado.
- **Bloqueio de bootstrap local:** a stack isolada começou a aplicar migrations, mas falhou em `20260620211106_initial_schema.sql`: ela tenta criar `profiles`, já criada por `20250620000000_initial_schema.sql` (ambas declaram `CREATE TABLE profiles` na linha 4). O Supabase CLI parou os containers do projeto temporário. Nenhum container/volume da stack `Fate_Eight` foi parado ou alterado. Não fiz repair, reset, edição de migration, link ou acesso ao Supabase remoto.
- Como não existe banco QA inicializável nem sessão de teste autorizada disponível, não iniciei a API/UI autenticada e não capturei screenshots. Não há evidência visual nova. Permanecem sem validação as cinco páginas — Início, Atividades, Treino/player, MyPlant e Alimentação — em 320, 390, 430, 768 e 1440 px, incluindo estados carregados/vazios, rolagem, navegação, alvos de toque, modais, teclado/foco, zoom de texto e movimento reduzido.
- `git diff --check` passou após esta atualização. Gates de lint/test/build e commit ficam pendentes até a revisão visual poder ser executada; não declarar polimento visual concluído.
- **Para retomar:** corrigir a inicialização de banco vazio de forma compatível com o histórico imutável de migrations, ou disponibilizar um projeto/branch Supabase exclusivamente QA, descartável e sem dados reais, com o schema desta branch aplicado. Não enviar segredo pelo chat nem gravá-lo no repo; configure as credenciais QA apenas no ambiente local do processo. Depois disso, registrar/cadastrar uma conta sintética pelo fluxo normal e concluir o onboarding. Exemplo de identificador sintético: `qa-design-review@evolyn.test` (sem senha predefinida neste checkpoint).
## Ajustes direcionados pelos screenshots — 23/09/2026

- O botão MyPlant agora recebe `snapshot.settings.cup_size_ml`. O texto, o progresso em ml, o rótulo acessível, o feedback e o valor enviado usam a mesma dose capturada no início do gesto de segurar; isso evita divergência se a preferência mudar durante o gesto.
- Acrescentei `WaterHoldButton.test.tsx`: uma configuração de 350 ml é anunciada e enviada como 350 ml.
- Removi os disclosures nativos de **Rotinas salvas** em Atividades e **Progresso do core** em Treino. Ambos são seções visíveis no fluxo normal; outros disclosures que não aparecem nos screenshots não foram alterados.
- Os botões **Adaptar treino** e **Trocar treino** agora usam duas colunas de largura igual quando aparecem juntos; se só houver uma ação, ela ocupa a linha.
- Validação direcionada: client tests passaram (31 testes / 12 arquivos); lint do client passou sem erros (5 warnings Fast Refresh conhecidos); build do client passou. Avisos de build ainda presentes: chunk principal 775,75 kB, `eval` de `lottie-web` e import dinâmico inefetivo do Capacitor. `git diff --check` passou.
- Os screenshots enviados orientaram estes três ajustes. Ainda não houve sessão QA autorizada para conferir a branch no navegador; o restante da matriz visual continua pendente pelo bloqueio de banco local registrado acima. Não criar screenshots simulados como evidência. A branch permanece sem commit enquanto a etapa visual autenticada não puder ser concluída.

## Continuação — revisão dos ajustes e gates em `main` — 23/09/2026

- Segui a instrução mais recente de trabalhar diretamente em `main`. `HEAD` e `origin/main` estão em `af81187296480a65c74d7bfaf2050af75472bb9a`; todas as alterações de polimento continuam locais e sem commit. Os stashes existentes foram preservados, inclusive `stash@{0}`; nenhum stash novo foi criado.
- O ambiente QA isolado preparado por `scripts/start-local-qa.ps1` permanece local, com Supabase nas portas 56321/56322 e API em `http://localhost:3001` (health respondeu 200). A interface responde em `http://localhost:5174/`. Nenhuma conta foi criada; o cadastro continua sendo pelo fluxo comum em `/register`, com endereço sintético `qa-design-review@evolyn.test` e onboarding normal. Não usar conta, sessão ou dados de produção.
- A seleção do navegador integrado foi tentada pelo runtime oficial: seleção retornou `No browser is available` e `agent.browsers.list()` retornou `[]`. O endpoint DevTools local não estava ativo; duas tentativas para iniciar Chrome isolado com perfil temporário foram rejeitadas pela política de execução (`blocked by policy`). Não capturei screenshots nem inspecionei DOM/renderização autenticada. Ainda faltam evidências das cinco páginas — Início, Atividades, Treino/player, MyPlant e Alimentação — em 320, 390, 430, 768 e 1440 px, e dos estados listados na matriz A–D: carregamento/vazio, rolagem/overflow, navegação e alvos, diálogos/foco por teclado, zoom de texto e movimento reduzido.
- Ajuste MyPlant: o botão recebe `cup_size_ml` do snapshot; a dose selecionada é capturada quando o gesto começa e usada no progresso, rótulo acessível, callback de rega e feedback. O teste cobre 150, 200, 250, 300, 350 e 500 ml e a troca de configuração no meio do gesto. Isso valida o componente isolado; não substitui o smoke autenticado/API no navegador.
- As seções **Rotinas salvas** e **Progresso do core** foram deixadas abertas como seções comuns, removendo os dois disclosures das capturas. **Adaptar treino** e **Trocar treino** usam duas colunas iguais; quando só há uma ação, ela ocupa a linha. Sem conferência visual em runtime.
- Gates repetidos: `git diff --check` passou; `npm run lint` passou com 5 warnings Fast Refresh conhecidos; `npm test` passou com 37 testes client / 12 arquivos e 709 server / 91 arquivos; `npm run build` client/server passou. `npm run cap:sync` não foi executado porque não houve mudança nativa.
- Bundle principal: 775,75 kB minificado (220,93 kB gzip), versus 773,76 kB na base `origin/main` registrada acima: +1,99 kB (+0,26%). Avisos separados: chunk acima de 500 kB, `eval` dentro de `lottie-web` e import dinâmico inefetivo de `@capacitor/app`; eles não representam aprovação visual.
- Estado de entrega: **implementação e gates locais aprovados; validação visual autenticada pendente; sem commit/push**. Para completar, abrir `http://localhost:5174/register` em uma sessão local, cadastrar a conta sintética e concluir o onboarding; então disponibilizar o navegador integrado nesta sessão para captura e inspeção. Não declarar o polimento concluído antes dessa revisão.

## Retomada via Chrome DevTools — 23/09/2026

- O Chrome isolado agora responde em `http://localhost:9222`; Vite (`localhost:5174`) e Supabase QA (`localhost:56321`) também estão ativos.
- A API Express em `localhost:3001` estava parada. Iniciei somente o processo server com URL/chave do Supabase local QA obtidas em memória por `supabase status`, `JWT_SECRET` temporário e dotenv vazio fora do repo. Health retornou 200; nenhum `.env` foi lido ou alterado.
- Conectei ao alvo Evolyn por CDP e naveguei à rota inicial. O app redirecionou para `/welcome` e mostra “Já tenho uma conta”; portanto, a sessão conectada não está autenticada agora. Não consultei cookies, tokens ou storage, e não fiz login automatizado.
- Ainda não iniciei a inspeção visual autenticada nem gerei capturas. Próximo passo: entrar manualmente, na aba já conectada, com a conta QA sintética existente. Não enviar a senha pelo chat. Após a tela autenticada aparecer, retomar as cinco páginas e cinco larguras solicitadas.
