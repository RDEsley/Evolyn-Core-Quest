# Evolyn — performance, responsividade e carregamento

> HISTORICO: snapshot da rodada indicada, nao fonte de regras vigentes de economia. Consulte a secao Fonte atual da economia em `NOTES.md` antes de implementar XP, Pontos da Meta ou Presente Diario.

## Escopo e metodologia — 29/09/2026

- Base: `78606b7de7fa255e36cbde5c45d34c843d89209c`, branch `main`.
- Build de produção servido pelo Vite Preview em `127.0.0.1:4173`; API local na porta 3001, com configuração existente. Login normal na conta expressamente autorizada pelo mantenedor. Inspeção de navegação; sem executar claims, rega, compras, conclusões, ferramentas QA ou alterações administrativas.
- Browser integrado indisponível; Chrome local controlado por agent-browser/CDP. Medições de Network, paint, heap após GC e contadores de DOM/listeners; heap snapshots analisados somente em memória, sem exportar dados da conta.
- Screenshots locais em `%TEMP%/evolyn-performance-evidence`, excluídos do Git porque mostram dados da conta. Cada página tem arquivo `<pagina>-<largura>.png`; casos específicos e métricas têm arquivos próprios.
- React Profiler não produziu captura utilizável neste ambiente. Não há contagem comprovada de commits/rerenders por consumer nem INP real/RUM. Não atribuir a alterações de contextos ganhos não medidos.

## Achados e correções

| Achado | Correção | Evidência |
| --- | --- | --- |
| Cursor decorativo global com RAF, pointermove, seis pontos e ripple | Removidos componente, import, montagem e CSS | Ausência no código/runtime; nenhuma flag escondendo o loop |
| Cada retorno a Notificações buscava quatro fontes e substituía conteúdo por loading | Store compartilhado por conta, deduplicação, TTL e atualização seletiva | Três retornos: 12 GETs derivados e 3 flashes antes; 0 GETs e 0 flashes depois, dentro do TTL |
| Motor Lottie no bundle inicial | Renderer lazy apenas quando existe animação para apresentar | Chunk inicial ~774 → ~399 kB; Lottie separado |
| Pré-carregamento de celebração mesmo sem evento | Carrega áudio/JSON quando há celebração pendente | Removido timer incondicional de 2,5 s; preservados playback e cleanup |
| Lottie em loop e MyPlant fora da tela | IntersectionObserver, visibility e reduced-motion | Testes de pausa/retomada/cleanup; MyPlant `data-motion=static` em reduced-motion |
| Cenas MyPlant retidas a cada saída | Descarte da textura compartilhada DFG_LUT pelo uniform público do material | Retainer: textura → listener do renderer → canvas → página antiga; DOM/listeners deixam de acumular |
| Projeções de layout compartilhado retinham cadeias de componentes desmontados | Destaques de navegação com opacity; cards mantêm layout local sem layoutId global | Heap apontou `sharedNodes → prevLead → resumeFrom` encadeado entre navegações |
| Respostas antigas em buscas/listas | Guards por sequência em Amigos e por efeito em Ranking | Código preserva resultado da solicitação atual; refresh após seguir não apaga a lista |
| Overflow a 768 px com sidebar | `min-w-0` no conteúdo flex; Admin mantém dois cards por linha até 1024 px | MyPlant: scrollWidth 992 → 768; Admin: 969 → 768 |
| Google Fonts descoberto via CSS import | Links no HTML com preconnect e display=swap | Mesmas famílias e pesos; sem mudança de marca |

### Consistência das notificações

- Fonte de verdade: APIs existentes. Cache somente em memória, isolado por ID de conta, apagado em logout/401/troca de conta; nenhuma resposta autenticada adicionada ao service worker.
- TTL de 60 s por fonte. Abertura/foco/retorno à visibilidade revalidam dados vencidos; não há polling de rede a cada minuto. O timer detecta somente virada de dia em São Paulo.
- Peso invalida peso; preferências alimentares invalidam perfil; estados de refeição invalidam o dia; configuração da planta invalida a planta. Virada do dia invalida dia/planta.
- Requisições simultâneas compartilham promises. Versões descartam respostas iniciadas antes de uma mutation. Falha mantém snapshot anterior e apresenta retry, sem skeleton infinito.
- Editor aplica resposta confirmada pelo servidor. Agendador e editor compartilham as quatro fontes. Agendador aguarda fontes e atividades iniciais válidas para não cancelar agendamentos com snapshot incompleto.
- Atividades continuam com fonte própria e guard de resposta; atualização de atividade revalida somente atividades. Opt-out continua permitindo cancelamento imediato.
- Duas consultas de elegibilidade ao presente diário ainda apareceram na alternância de Hoje. São leituras de estado/recompensa do servidor, preservadas deliberadamente; não foram contabilizadas como GETs derivados eliminados.

### Memória e MyPlant

- Antes: cada visita deixava aproximadamente 952–956 nós DOM e 40 listeners. Dez ciclos em navegador recém-aberto: 1.017 → 9.658 nós e 417 → 783 listeners; heap 6,35 → 17,69 MB, incluindo carregamento inicial do 3D.
- Primeiro reparo: DOM e listeners constantes entre ciclos 5 e 40 (1.933 / 451 em uma medição). A inspeção adicional identificou projeções de layout compartilhadas retidas; estas também foram removidas.
- Medição final em nova aba, sessão normal e 30 ciclos: após aquecer o 3D, DOM/listeners permaneceram em **1.928 / 451** do ciclo 5 ao 30. Heap: ciclo 10 = 13,78 MB; 15 = 14,00; 20 = 14,19; 25 = 14,31; 30 = 14,35; após espera/GC = 14,37. A curva se aproxima de um platô, em contraste com a retenção de uma página por visita. Não equivale a teste de duração ilimitada ou memória GPU em dispositivo.
- O tracking da LUT usa `Material.onBeforeCompile` e `Texture.dispose()`, preservando callbacks e chave de programa. Não importa internals duplicados, altera node_modules, reduz qualidade ou muda a geração da árvore. Testes cobrem uniform preenchido depois da compilação, deduplicação, materiais do usuário e cleanup repetido.
- Referências das APIs utilizadas: [Material](https://threejs.org/docs/pages/Material.html), [descarte de recursos](https://threejs.org/manual/pages/how-to-dispose-of-objects.html). A limitação foi observada no Three instalado, 0.186.1; reavaliar o workaround ao atualizar o renderer.
- Geometrias procedurais já usam memoização; copa/partículas usam instancing. DPR móvel baixo, frameloop demand quando estático, sem novo pós-processamento ou redução visual.

## Bundle de produção

Valores do Vite, kB decimais; comparar os mesmos comandos, sem afirmar ganho equivalente em latência.

| Artefato | Antes minificado / gzip | Depois minificado / gzip |
| --- | --- | --- |
| Principal JS | 774,10 / 220,31 | aproximadamente 399,45 / 128,38 |
| LottieRenderer | dentro do principal | 317,26 / 81,28, lazy |
| MyPlantWorld | 946,42 / 252,76 | 947,08 / 253,05, lazy |
| CSS principal | 644,38 / 118,78 | 643,88 / 118,65 |

Redução aproximada do principal: 48,4% minificado, 41,7% gzip. Parte do custo foi adiada para a animação efetivamente utilizada; não desapareceu do produto. Three/R3F continuam fora do shell.

Warnings separados da aprovação visual: chunk MyPlantWorld >500 kB, `eval` do lottie-web, import dinâmico inefetivo de Capacitor e cinco warnings Fast Refresh conhecidos. Não aumentar limite do bundler para esconder avisos.

## Cobertura da auditoria

- **Boot/AppProvider:** Auth já reutilizado por AppProvider; value/callbacks já estabilizados em partes relevantes. Sem divisão especulativa de contextos. Hidratação inicial, auth e migração legada mantidas. Profiling React por consumer pendente.
- **Loading/erros:** correção concentrada no remount derivado e refresh de Amigos. Collection/Customize já têm loading contextual, erro recuperável e `Equipando…`/`Salvando…`; Settings já coalesce autosave de áudio. Records conserva registros durante atualização; Achievements tem retry. Os loaders iniciais legítimos continuam existindo.
- **Rotas/listas/Admin:** lazyWithRecovery preservado e estendido ao 3D/Lottie com props tipadas. Overview e abas Admin já são lazy, consultas administrativas paginadas. Histórico/filtros locais já memoizados onde pertinente; sem virtualizador novo para listas pequenas.
- **Efeitos/motion/CSS:** removido trabalho global decorativo; celebrações por eventos preservadas. Navegação usa opacity e ícones existentes; cards conservam swipe, fases de conclusão e layout local. Não removidos blur/sombras por suposição.
- **Imagens/fontes:** avatars e contêineres existentes revisados, sem conversão em massa. Google Fonts descoberto mais cedo; sem promessa de FCP decorrente só dessa mudança.
- **Áudio:** engine e dois players de crossfade preservados; não recriar engine por render. Apenas prewarm incondicional removido.
- **Prefetch:** sem baixar todas as rotas ou 3D em idle. Adiado trabalho sem intenção do usuário; nenhuma nova biblioteca pesada.
- **PWA:** fluxo de versão/build, AppUpdateProvider e push mantidos; não há novo cache de API autenticada no SW.
- **Economia:** saldo, XP, claims e conclusões continuam server-authoritative. Nenhuma recompensa otimista introduzida.
- **Scheduler:** fila e diff nativo existentes preservados. Testes locais não representam entrega real de notificações Android/iOS.

## QA visual e cenários

Matriz capturada: Home, Atividades, Notificações, Treino, Alimentação, MyPlant, Perfil e Admin Overview, nas sete dimensões abaixo (56 combinações):

`320×568`, `360×800`, `390×844`, `412×915`, `768×1024`, `1366×768`, `1440×900`.

Inspeção visual de amostras mobile/tablet/desktop, screenshots por combinação e checagem automatizada de overflow. MyPlant/Admin foram recapturados após correção. Nenhuma falha HTTP >=400 ou exceção JavaScript observada na matriz online.

Matriz inteira repetida no build final: 56/56 sem overflow horizontal. Editor de notificação a 390 px: abertura com foco interno, Tab dentro do modal, Escape fecha, sem salvar mudanças. Scroll sintetizado no MyPlant moveu a página 402 px sem overflow; não equivale a medição de FPS em aparelho. Customize, Collection, Settings, Achievements e Records também abertos a 390 px, sem overflow/erros de API ou exceções. Evidências adicionais em `interactions.json` e screenshots nomeados por tela.

- Rede rápida: navegação e matriz acima.
- Slow 4G simulado (150 ms, download 200.000 B/s, upload 93.750 B/s) + CPU 4×: Atividades FP 1.708 ms, FCP 2.208 ms. Amostra de laboratório com cache aquecido, sem baseline equivalente; não é INP.
- Offline: Notificações conserva nove cards conhecidos sem loader bloqueante ao alternar abas.
- Reduced motion: MyPlant estático, sem overflow.
- Admin: somente Overview. Não abrir listagens de outros usuários nem executar comandos QA para fabricar cobertura.

## Gates e entrega

- `npm run lint`: aprovado, zero erros, cinco warnings Fast Refresh preexistentes.
- `npm test`: mídia válida, **82 testes cliente / 731 servidor** aprovados. Duas asserções de contrato por texto foram atualizadas para exigir lazyWithRecovery no 3D e prewarm apenas do áudio da celebração pendente; suites permaneceram habilitadas.
- `npm run build`: client e server aprovados.
- `npm run cap:sync`: Android/iOS/Web sincronizados; nenhuma validação em device inferida desse comando.
- `git diff --check` e `npm run check:text-encoding`: aprovados.
- Preservadas as cinco exclusões locais preexistentes de PNGs de folhas, fora do commit desta tarefa; stashes mantidos. Sem migration, dependência nova, bump, tag ou release.
- Destino autorizado: commit desta entrega diretamente em `origin/main`; resultado do push/checks remotos informado ao final da execução. Este documento não afirma CI verde antes do push.

## Limites e próximos passos

- Sem dispositivo Android/iOS, Web Push real, medição de GPU/bateria em celular intermediário ou INP de usuários. `cap:sync` valida integração/artefatos, não execução em dispositivo.
- Sem perfil quantitativo de rerenders do AppProvider; não declarar qual consumer é o mais caro.
- Conta real autorizada: operações que alteram dados/economia não foram executadas para teste. Cobertura dessas operações depende de testes existentes; falta smoke isolado de mutações com rede lenta/falha.
- Estados de todas as idades/skins do MyPlant e todas as ferramentas Admin não foram visualmente certificados nesta rodada.
- Metas práticas: nenhum cursor RAF permanente, cache derivado imediato em remount, nenhuma resposta antiga sobrescrevendo busca atual, DOM/listeners estáveis após aquecimento, 3D fora do shell e pausado fora da tela. Fluidez física e INP precisam de medição em dispositivos representativos.
