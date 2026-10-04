# Evolyn core upgrade checkpoint

> HISTORICO: snapshot da rodada indicada, nao fonte de regras vigentes de economia. Consulte a secao Fonte atual da economia em `NOTES.md` antes de implementar XP, Pontos da Meta ou Presente Diario.

## Base e ambiente

- HEAD inicial: `1665b4016d19f4f45189699c8642c5909db50991`; branch: `feat/core-trustworthy-flows`.
- A remoção preexistente `D PROMPT_MESTRE_EVOLYN_TREINO_ATIVIDADES_ALIMENTACAO.md` foi preservada. Conteúdo lido do `HEAD`, sem restaurar o arquivo.
- Ambiente: Node `v22.20.0` (engine 22.x), npm 10.9.2. No PowerShell usar `npm.cmd` porque a política bloqueia `npm.ps1`.
- Supabase Skill e Postgres Best Practices consultadas. RPC usa `SECURITY INVOKER`, `search_path = ''`, relações `public.` qualificadas e execução concedida apenas a `service_role`. `supabase migration new` gerou a migration.

## Etapa 0 — baseline concluída

- `npm ci --ignore-scripts`, `npm ci --prefix client`, `npm ci --prefix server`: passaram.
- `npm run lint`: passou com 5 avisos Fast Refresh preexistentes.
- `npm test`: passou (mídia 27/27, cliente 27, servidor 688).
- `npm run build`: passou (cliente e servidor); avisos preexistentes de chunk >500 kB, `eval` em `lottie-web` e import dinâmico inefetivo do Capacitor.
- `EnvironmentTeardownError` não reproduzido em Node 22: testes completaram sem teardown não tratado. Imports `void import()` continuam em `AppBootGate`; nenhum ajuste cego foi feito.
- Mapa de contratos: treino `POST /workouts/complete` → `workout_history`, ciclo/plano e RPC de recompensa diária; atividade `/activities/:id/complete` → `complete_activity_atomic`, `activity_logs`, Dia Ativo e reconciliação de gamificação; rotina usa `routines`/`routine_items` e o mesmo fluxo de conclusão; perfil alimentar `/nutrition/profile` → `nutrition_profiles`; alimentos/batches/receitas → `food_logs`, `nutrition_daily_meal_states`, claims `nutrition_daily_meal_claims` e `recordValidDailyAction`. Rotas protegidas por `requireAuth` e escopadas ao `req.userId`.

## Etapa 1 — implementação local validada; integração ainda pendente

- Corrigida a falha do lote: inserir `food_logs`, limpar `nutrition_daily_meal_states` e gravar resposta idempotente agora ocorrem em `create_nutrition_log_batch_atomic` na mesma transação.
- Reserva pendente com mais de 2 min pode ser retomada com comparação condicional de `updated_at`; a rota não marca falha em erro de resultado ambíguo, evitando liberar uma chave após possível commit.
- Datas alimentares usam validação de calendário real; datas explícitas inválidas geram 400 em vez de cair silenciosamente em hoje.
- Migration nova: `supabase/migrations/20260923135620_nutrition_log_batch_atomicity.sql`, depois de `20260922130000_nutrition_log_batch_idempotency.sql`. Nada foi aplicado em projeto Supabase/produção.
- Teste PostgreSQL local via PGlite: migration executou; primeira gravação e retry retornaram o mesmo recibo com exatamente um log e skip removido; FK inválida reverteu log/skip/recibo. Sem teste de concorrência real, grants/RLS Supabase ou atualização do schema completo.
- `npm test --prefix server`: 690 passaram. `npm run lint` passou com os mesmos 5 avisos. `npm run build` passou. A dependência PGlite foi instalada temporariamente com `--no-save --package-lock=false`; executar `npm ci` final para restaurar `node_modules` antes dos gates finais.
- Lacunas ainda abertas na etapa: completar/validar retomada idempotente do avanço de ciclo/plano do treino; consolidar operações simples/receita/repetição de refeição sob a mesma proteção; validar concorrência e migração num projeto de teste Supabase identificado. A branch Supabase conectada ao projeto Evolyn está `MIGRATIONS_FAILED`; não usar produção como substituto.

## Etapa 2 — implementada e validada localmente

- Removido o mapa de macros fictícios. Um plano sem correspondência factual ao catálogo mostra totais desconhecidos; macros disponíveis são calculados sobre a base de porção do alimento. Plano diário de recomendações é enriquecido por uma busca exata de nomes no catálogo, sem busca por alimento na tela quando já resolvido.
- Importação preserva cada `raw_line`, marcadores numéricos reais, decimal/fração e conversão explícita kg→g; blocos do mesmo tipo ganham `slot_id` distinto. Correspondência do importador agora exige nome exato; aproximação fica pendente.
- Unidade doméstica sem conversão conhecida, item sem quantidade e item não mapeado não recebem macros/porção presumidos. O editor não confirma enquanto houver linha sem alimento ou quantidade inválida; remover uma linha é uma ação explícita.
- Arquivos: `shared/nutrition/{index,plan-import,recommendations}.ts`, `client/src/features/nutrition/{NutritionMealComposer,NutritionRecommendedPlan}.tsx`, `server/test/nutrition-2.test.ts`.
- Validação da etapa: `npm test --prefix server -- --run test/nutrition-2.test.ts` (20/20); lint cliente e servidor; `npm run build` cliente e servidor — passaram. Build ainda avisa sobre chunk >500 kB, `eval` em lottie-web e import dinâmico inefetivo de Capacitor. Lint cliente mantém 5 avisos Fast Refresh.
- Ainda fora do ambiente local: jornada autenticada de edição e gravação/reabertura real. A etapa 9 fará o inventário final de bloqueios de ambiente.

## Etapa 3 — implementada e validada localmente

- Sugestões de receita deixam de aparecer quando o perfil tem dieta/restrição/alergia, pois a listagem não traz ingredientes verificáveis. Navegação e busca manual continuam disponíveis. O banco atual não permite afirmar segurança de alérgenos por nome ou selo `verified`; catálogo completo com metadados de ingredientes permanece lacuna do produto, sem ser apresentado como seguro.
- Reestimativa explícita sem `goal` enviado usa o objetivo existente do perfil; modos manual e sem meta continuam sem recalcular ao editar preferências.
- Novo RPC/migration `20260923142237_nutrition_profile_atomic_patch.sql`: atualiza somente campos enviados e mescla as chaves JSONB de `preferences` no banco; clientes enviam patches das preferências alteradas, sem regravar o objeto inteiro. Smoke PGlite confirmou que atualizar lembrete mantém objetivo, meta e outra preferência. Campos de preferência são substituídos como unidade por chave.
- Falha de carregamento de perfil ou do diário não abre onboarding nem se apresenta como dia vazio; mostra tentativa novamente. Falha do dia anterior não bloqueia o atual. Remoção/skip/desfazer reconciliam com API em falha, sem restaurar snapshot de tela inteiro.
- Dia sem logs mostra “sem registro” e macros em traço. A API de progresso não infere consistência contra os slots atuais em datas passadas: totais e médias descrevem somente dias/refeições com log.
- Testes da etapa: nutrição e stats (24/24); lint e build passaram. SQL do RPC executado no PGlite. Vite continua com avisos de chunk grande, `eval` de lottie-web e import dinâmico de Capacitor; lint cliente mantém 5 avisos Fast Refresh.
- Sem sessão autenticada de teste ou Supabase de integração; nenhuma migration aplicada ao projeto remoto.

## Próxima etapa

## Etapa 4 — implementada e validada localmente

- Hoje agrupa horários do mesmo hábito em uma linha e mantém a lista completa de horários visível. Um log do dia marca essa linha diária como concluída; nenhum log ou recompensa foi criado para cada horário.
- Edição de nome/categoria mantém a agenda intacta. Se a pessoa altera somente os dias, os horários extras permanecem; alterar o campo de horário substitui intencionalmente a lista por um único horário. Detalhe exibe todos os horários.
- Rotas de atividade/rotina rejeitam agenda inválida em vez de normalizar silenciosamente: dias não inteiros/duplicados, horários impossíveis/duplicados, tipo inválido e data única impossível. Deep link de edição espera a carga; falha mantém a intenção e apresenta retry; atividade não prevista hoje ainda abre a edição.
- Medida opcional do check pt-BR aceita vírgula ou ponto decimal e bloqueia valores ambíguos, não finitos ou zero. `value` segue pelo cliente → endpoint → serviço/RPC; unidade fica em `metrics.unit`. Insights limitam a janela fechada aos últimos 30 dias, convertem m/km, ignoram páginas, deduplicam mínimo/full por atividade/dia e dizem “registrou km em atividades”, sem inferir caminhada.
- `buildDeterministicInsights` agora recebe criação e unidade tipada da atividade em ambas as chamadas de serviço, para não contar períodos anteriores à atividade e só considerar distância com unidade.
- Validação: `activities-insights` + `activity-today-filters` (20/20), lint cliente/servidor e build passaram. Sem autenticação/browser de teste; rotinas continuam nos fluxos existentes e não tiveram uma jornada integrada real nesta máquina.

## Próxima etapa

- Etapa 5: auditar experiência, elegibilidade, dose e progressão do Treino, sem mudanças de taxonomia ou prescrição clínica. Validar os contratos antes de avançar.

## Etapa 5 — implementada e validada localmente

- Perfil de treino abdominal separa `experience` de `intensity`. Perfis V2 antigos sem experiência são sanitizados como `iniciante`; valor explícito inválido é rejeitado. Wizard permite escolher experiência dentro da etapa de agenda, sem criar uma nova etapa obrigatória.
- Recomendação usa experiência para filtrar exercícios e calcular parâmetros; intensidade continua controlando dose. Usuários sem perfil abdominal recebem recomendação conservadora de iniciante.
- Dose deixou de crescer com semanas/sessões contadas. Aumento de esforço fica suspenso até existir sinal explícito de percepção do usuário após a sessão.
- Recomendação e substituição compartilham elegibilidade por nível, exercícios abdominais conhecidos, restrições físicas e itens bloqueados. Exercícios fixados preservam ordem, são limitados ao tamanho da sessão e os excedentes/incompatíveis permanecem salvos; a descrição avisa quando há excedentes.
- Validação: perfil e plano de treino (25/25 testes), lint cliente/servidor e builds cliente/servidor passaram. Build ainda reporta os avisos conhecidos de chunk grande, eval de lottie-web e import dinâmico do Capacitor.
- Sem teste de usuário autenticado; perfil salvo e substituição foram validados por contrato/build, não por jornada visual real.

## Próxima etapa

- Etapa 6: robustecer player, retomada de sessão e conclusão idempotente; acrescentar resumo do realizado e feedback opcional antes de usar esse sinal para personalização.

## Etapa 6 — implementada e validada localmente

- Player agora usa prazo absoluto persistido para séries cronometradas e descansos; retorno à aba atualiza o tempo restante pelo relógio e expiração durante suspensão segue o mesmo fluxo. Pausar congela o tempo restante; retomar cria novo prazo. Snapshots antigos seguem aceitos.
- O player persiste as séries concluídas e, ao salvar, envia apenas exercícios/séries realmente concluídos. A tela final compara exercícios e séries realizados com o planejado. Pular exercício não registra execução; é necessário concluir ao menos uma série para salvar.
- Conclusão mantém `completion_id` por sessão e `createOnce` no histórico; retentativa recupera a conclusão/recompensa existente. Perfil de dor e dificuldade foi acrescentado depois da gravação, com esforço fácil/adequado/difícil e campo de dor separado, opcional e sem conselho clínico. RPC exige o histórico pertencer ao usuário e permite atualização idempotente.
- Migration pendente de aplicação remota: `supabase/migrations/20260923145519_workout_completion_feedback.sql`. Nenhuma migration foi aplicada ao projeto Supabase.
- Validação: player + recordes + perfil abdominal (25/25 testes); lint e build cliente/servidor passaram. Build continua com avisos conhecidos de chunk >500 kB, eval no lottie-web e import dinâmico inefetivo do Capacitor.
- Sem teste visual autenticado nem teste de pausa/retomada em Android/iOS; cronômetro validado com casos de deadline, suspensão e expiração em testes unitários.

## Próxima etapa

- Etapa 7: simplificar a primeira dobra e a navegação de Treino, reduzir carregamento de recursos avançados e revisar acessibilidade/responsividade. Registrar no checkpoint qualquer parte que dependa de sessão autenticada ou medição real.

## Etapa 7 — simplificação de Treino implementada e validada em build

- Abas visíveis agora são “Hoje” e “Meus treinos”; a segunda expõe treinos salvos e personalização. Primeira dobra apresenta recomendação, nível abdominal, duração e equipamento, com acesso à adaptação e CTA fixo “Começar treino”. Sessão persistida habilita “Retomar treino” sem esperar bibliotecas/recomendação.
- Ranking saiu do cabeçalho operacional. Playlist e intensidade foram movidas para preferências avançadas; progresso/jornada e gráficos ficam recolhidos e só carregam ao abrir. Modais/editor/biblioteca são importados sob demanda. O chunk TrainingPage caiu de ~66 kB para ~46 kB (tamanho minificado Vite, antes/depois local).
- Validação: lint cliente e build passaram após reorganização; build gera os chunks avançados sob demanda. Sem sessão autenticada nem teste visual real em viewport móvel nesta etapa. Permanecem avisos globais conhecidos: chunk principal >500 kB, `eval` no lottie-web e import dinâmico do Capacitor.

## Próxima etapa

- Etapa 8: executar a matriz de regressão integrada para alimentação, atividades/lembretes, MyPlant/água, conclusão de treino, idempotência e contratos existentes; completar lacunas reveladas antes dos gates finais.

## Etapa 8 — atividades, lembretes e ações contextuais implementados e validados localmente

- Navegação de Atividades agora prioriza Hoje / Lembretes / Missões. `?tab=rotinas` continua como alias e expande Rotinas salvas dentro de Lembretes; links de edição existentes seguem abrindo a rotina preservada. Nenhum dado de rotina foi apagado.
- Lembretes gerais aceitam intervalo, dias, início e fim exclusivo; os horários são calculados na agenda, com prévia da janela. MyPlant continua usando sua configuração única de intervalo e copo, sem criar um segundo lembrete de água. Notificações nativas são reconciliadas por diferenças, sem cancelamento total em cada sincronização.
- Ações contextuais Web Push e Capacitor foram adicionadas: concluir atividade, registrar copo, adiar aviso/atividade/água por 15 min e abrir contexto de refeição, treino ou rotina. A conclusão/rega usa chave estável por ocorrência; recorrências nativas incluem dia e horário na chave para não colidir entre semanas. O service worker apenas abre o destino e envia identificadores; não acessa a sessão nem grava diretamente.
- Registro de atividade pela notificação entra no fluxo protegido já existente e só remove a intenção da URL após confirmação. MyPlant registra o volume configurado. A RPC exige correspondência entre volume e `cup_size_ml`; migration pendente: `20260923151657_myplant_configured_cup_size.sql`.
- Migrações locais pendentes: atomicidade do lote alimentar (`20260923135620`), patch de perfil (`20260923142237`), feedback pós-treino (`20260923145519`) e copo MyPlant (`20260923151657`). Nenhuma foi aplicada remotamente; o projeto conectado continua sem ser um ambiente de integração seguro.
- Validação final desta etapa: `npm test` passou (mídia 27 mapeados/24 arquivos sem avisos; cliente 27/27; servidor 707/707 em 91 arquivos), `npm run lint` passou (5 avisos Fast Refresh preexistentes), builds de cliente e servidor passaram. Build ainda avisa chunk principal ~774 kB, `eval` do lottie-web e import dinâmico inefetivo do Capacitor.
- Testes foram de unidade/contrato e build local. Sem aparelho Android/iOS, navegador com push instalado ou sessão autenticada para demonstrar ações do SO. Botões Web Push continuam dependentes do suporte do navegador/plataforma; o fallback é abrir a rota contextual.

## Próxima etapa

- Etapa 9: fechar a experiência de Alimentação (seleção editorial de fichas, preparo/porções e filtros), rever atualização de estado e medir desempenho antes/depois. A curadoria de 24 fichas ainda não foi implementada nesta execução; sem sessão autenticada de integração, não inventar IDs de alimentos nem dados nutricionais. Medição de INP real e validação visual autenticada também dependem de ambiente com sessão e tráfego/aparelhos.

## Etapa 9 — otimização parcial validada; curadoria editorial ainda pendente

- Alimentação atualiza o dia afetado depois de registrar/repetir/remover um consumo, sem recarregar perfil, dia anterior e catálogo de receitas. Trocar de aba preserva a instância e rolagem de Hoje/Receitas depois da primeira visita; deep links também marcam a aba de destino como visitada.
- Validação após esses ajustes: cliente 27/27 testes, lint sem erros (os mesmos 5 avisos Fast Refresh), build TypeScript/Vite passou. Chunk NutritionPage ficou ~106 kB; este número é bundle individual de produção, não INP nem tempo real de carregamento.
- Ainda pendente nesta etapa: revisar editorialmente 24 fichas com instruções/contexto de pré-preparo, adicionar filtros de 10 min/20 min/sem fogão e mostrar alternativas da receita sugerida. O catálogo existente está em migrations imutáveis; a alteração deve vir em migration nova e preservar IDs/favoritos. Também faltam comparativo reproduzível de INP/lab, sessão autenticada visual e validação com plataforma de push real.

### Atualização de validação da Etapa 9

- Depois da anotação inicial acima, foram concluídos os filtros Ate 10 min / Ate 20 min / Sem fogao (o último usa tag `sem_cozimento` já presente no catálogo) e a tela Hoje agora lista uma sugestão principal mais até duas alternativas compatíveis; restrições alimentares sem ingredientes verificáveis continuam suprimindo todas as sugestões.
- Gates repetidos após os últimos ajustes: `npm test` passou (27/27 cliente, 708/708 servidor em 91 arquivos, validação de mídia sem erros); `npm run lint` passou com 5 avisos Fast Refresh; `npm run build --prefix client` e `npm run build --prefix server` passaram. Build de cliente ainda reporta chunk principal ~774 kB, `eval` do lottie-web e aviso de import dinâmico do Capacitor.
- A curadoria editorial das 24 fichas segue pendente e não foi simulada nesta execução.

### Conclusão da curadoria editorial local (Etapa 9)

- Nova migration `20260923170000_nutrition_recipe_editorial_cards.sql` revisa 24 receitas globais por nome sem trocar IDs, itens, macros ou favoritos. Instruções originais agora dizem quando usar ingredientes já cozidos e qual etapa ficou fora do tempo anunciado. Cuscuz deixa explícitos hidratação/preparo antes dos ~2 minutos de micro-ondas (com a referência de preparo da Panelinha); overnight oats exige refrigeração por pelo menos 6 horas e aparece como preparo antecipado.
- O catálogo recebe tags para 8 opções sem cozimento, componentes já cozidos e 1 preparo antecipado. A lista exibe esses contextos antes de abrir a ficha. Filtros por até 10 min, até 20 min e sem fogão; Hoje sugere uma receita principal e até duas alternativas, e não sugere pratos quando as restrições do perfil não podem ser conferidas nos ingredientes.
- Smoke PGlite isolado executou a migration contra 24 linhas correspondentes: 24 atualizadas; 8 com `sem_cozimento`; 1 com `preparar_antes`; referência e três passos do cuscuz presentes. Isso valida o SQL e o shape editorial, mas não é substituto para testar as migrations no banco de integração.
- Migrations locais agora são cinco e seguem sem aplicação remota: as quatro listadas na Etapa 8 mais a curadoria acima. O projeto Supabase conectado continua em estado de falha de migrations; não foi usado como ambiente de teste.
- G1 final da implementação local: `npm test` passou (27 cliente, 708 servidor/91 arquivos, mídia sem erros); `npm run lint` passou com 5 avisos Fast Refresh; builds cliente e servidor passaram. O build individual de NutritionPage ficou ~106 kB. Não há comparação INP nem teste visual autenticado/plataforma nativa; não foram inventados ganhos de milissegundos.

## Checkpoint atual

- Etapas 0–9 implementadas e validadas localmente no escopo acima. Pendem validação autenticada em viewport móvel, teste Web Push/Android/iOS, aplicar as cinco migrations somente após recuperar um projeto Supabase de integração saudável, medir INP laboratório/real em condições comparáveis e resolver o estado atual do CI remoto. Nenhum commit, push, deploy ou release foi feito.

### Fechamento da operação de repetição (persistência crítica)

- `POST /nutrition/logs/repeat-meal` agora exige chave de idempotência, calcula o hash incluindo dia/tipo/IDs da origem/porções, reserva a chave por usuário e usa o mesmo RPC transacional do lote. Retentativa de uma ocorrência concluída devolve os logs originais; atualizações de atividade diária não convertem sucesso de gravação em falha. O cliente deriva uma chave estável dos logs de origem, dias e refeição.
- Teste de contrato cobre reserva antes do RPC e replay; validação final repetida: `npm test` passou (27 cliente, 709 servidor/91 arquivos, mídia limpa), lint passou com 5 avisos Fast Refresh, builds cliente/servidor passaram. `git diff --check` não aponta whitespace; permanecem somente avisos de conversão CRLF em dois arquivos.
- O fechamento é local. As cinco migrations permanecem sem aplicar, não houve commit/push/deploy e a exclusão preexistente do prompt foi preservada.
- Ajuste final: tanto o replay de lote quanto o replay de refeição repetida recuperam também a marcação idempotente de Dia Ativo após um commit cujo processo tenha parado antes desse efeito derivado. Revalidação depois da mudança: 27 testes cliente, 709 testes servidor/91 arquivos, lint sem erros (5 avisos Fast Refresh) e build do servidor passaram; build do cliente havia passado sem alteração posterior de código cliente.

## Fechamento operacional — 23/09/2026 (BLOCKED)

- A API Supabase confirmou o projeto **Evolyn Core Quest**, ref `bhjpxkrqwllmtctqymhh`, como `ACTIVE_HEALTHY`; a listagem de migrations e o schema público estavam acessíveis. Nesta cópia, porém, não existe `supabase/config.toml` e o comando `supabase` não está instalado/disponível. Portanto não foi possível executar `migration list --linked`, `db push --dry-run` ou `db lint --linked` pela CLI.
- Comparação de timestamps via histórico remoto/API: 83 migrations locais, 77 remotas, **local-only = 6**, **remote-only = 0**. Além das cinco migrations pedidas, falta remotamente `20260922130000_nutrition_log_batch_idempotency.sql`. O conjunto, portanto, não corresponde ao requisito de exatamente cinco. Nenhuma migration foi aplicada; sem dry-run vinculado e diante da divergência, a aplicação foi bloqueada.
- Auditoria estática das cinco migrations pedidas não encontrou `DROP`/`TRUNCATE`, alteração de IDs ou remoção de colunas. As quatro alterações de funções/tabela usam `SECURITY INVOKER` e restringem execução ao `service_role`; `workout_completion_feedback` é tabela nova com cascades quando seu histórico/perfil pai for apagado; o RPC do lote apaga apenas o estado de refeição dentro da mesma transação dos logs/recibo. A migration editorial atualiza descrição, preparo, instruções, tags e `updated_at` das 24 fichas correspondentes; não altera IDs, itens, macros ou favoritos. O smoke PGlite local anterior atualizou 24 fichas, mas não valida o banco remoto.
- Gate local desta tentativa: `npm test` passou (27 cliente, 709 servidor em 91 arquivos; mídia 27 mapeados/24 arquivos/0 erros); `npm run lint` passou com 5 warnings Fast Refresh; `npm run build` passou. Os três comandos `npm audit --omit=dev` (raiz/cliente/servidor) encontraram 0 vulnerabilidades. `git diff --check` passou, com avisos apenas de conversão CRLF em dois arquivos.
- `npm run cap:sync` falhou após o build do cliente: o Capacitor CLI não conseguiu carregar `capacitor.config.ts` com TypeScript 7.0.2 e Node 22.14.0 (`Cannot find module/typescript compiler API` / suporte a strip-types não habilitado). O build Vercel de preview também falhou antes do build: o install acionou o `postinstall` recursivamente e o subprocesso Windows não encontrou `npm` no PATH. Nenhum deploy foi executado.
- Não foram executados smokes de API/autenticação nem jornadas autenticadas de Treino/Hoje/Alimentação; sem credencial QA confirmada, não se declara esses fluxos validados remotamente. Android/iOS e Web Push não foram validados em dispositivo, simulador ou navegador com push.
- Permanecem sem medição de INP real; build mantém chunk principal de ~774 kB, aviso de `eval` em lottie-web e import dinâmico inefetivo de Capacitor. CI remoto não foi revalidado porque não houve commit/push. Branch continua `feat/core-trustworthy-flows`; nenhum commit, push, release ou deploy foi feito. A exclusão preexistente do prompt foi mantida.
- **Resultado:** `BLOCKED`. Retomar após reconciliar a migration local `20260922130000` com o histórico remoto e configurar/confirmar a CLI ligada ao projeto, depois repetir dry-run e gates nativos/Vercel antes de commit/push.

## Reconciliação e fechamento — 23/09/2026

- Esclarecimento: este branch contém **seis** migrations legítimas local-only antes da aplicação; `20260922130000_nutrition_log_batch_idempotency.sql` é a migration-base necessária ao fluxo atual de lote e repetição de refeição. Ela cria recibos idempotentes por usuário/chave, com hash do pedido, status e resposta; `nutrition-repository.ts` reserva/consulta esses recibos e chama a RPC definida pela migration seguinte. Não foi removida.
- Auditoria conjunta das seis: sem `DROP` ou `TRUNCATE`; sem alteração de IDs, macros ou favoritos. A migration-base cria tabela/index com RLS e acesso apenas à API `service_role`; `nutrition_log_batch_atomicity` substitui a RPC para gravar logs, remover skip e concluir recibo na mesma transação; `nutrition_profile_atomic_patch` adiciona patch parcial JSONB por RPC; `workout_completion_feedback` cria tabela nova (cascades somente junto à remoção do histórico/perfil pai) e RPC; `myplant_configured_cup_size` substitui a RPC existente mantendo assinatura e verifica o copo configurado; a migration editorial atualiza somente descrição, tempo, instruções, tags e `updated_at` das fichas globais por nome. Constraints são aditivas/validativas; grants das RPCs novas/repostas são restritos a `service_role`; tabelas novas têm RLS. Nenhuma migration escreve sobre favoritos, itens ou fontes nutricionais/macros.
- CLI por `npx` v2.117.0; `supabase init` foi executado sem `--force` porque não havia config. O config gerado foi revisado e não contém segredo; `.temp` continua ignorado. `supabase link --project-ref bhjpxkrqwllmtctqymhh` confirmou o projeto correto e conectou sem solicitar senha. Histórico pre-push: exatamente as seis esperadas; `db push --dry-run` listou exatamente as mesmas seis. Aplicação normal concluída em ordem, sem repair/reset.
- Pós-push do banco: `migration list --linked` mostra todos os timestamps locais e remotos alinhados (83/83); `db push --dry-run` retorna `upToDate=true`, sem migrations; `local-only=0`, `remote-only=0`. `db lint --linked` não apresenta erros; mantém os mesmos warnings anteriores/posteriores em `claim_admin_test_level_rewards`, `myplant_home_atomic`, `water_myplant_atomic`, `claim_level_rewards`, `activate_myplant_boost_atomic` e `claim_myplant_passive_atomic`.
- Sanity check SQL remoto: 24 fichas globais alvo, 24 IDs distintos, 24 cartões completos com 3+ instruções, 86 relações de itens, 8 tags `sem_cozimento`, 1 tag `preparar_antes`; cuscuz e overnight oats têm os textos atualizados esperados. Favorites atualmente contém 0 relações globais, sem linhas perdidas nesta alteração (a migration não toca a tabela). A migration não altera IDs/itens/favoritos/macros; itens permanecem ligados às 24 fichas. Sem snapshot remoto prévio, identidade histórica dos valores não pode ser comparada, mas o SQL limitado e o estado pós-migration confirmam o escopo.
- Capacitor instalado e travado em 8.5.1 para CLI/core/Android/iOS; TypeScript 7.0.2 e Node 22.14.0. O loader da versão instalada usa TS native stripping em Node 22.6+ quando ativado. `npm run cap:sync` passou com `NODE_OPTIONS=--experimental-strip-types` apenas no processo de execução; nenhuma alteração foi feita ao `capacitor.config.ts`, aos scripts ou às versões.
- `where npm`, `where node`, `cmd` e subprocesso Node encontram npm no PATH do host. `npx vercel@59.25.4 build --yes` voltou a falhar dentro do install subprocess do próprio Vercel, cujo `cmd` não encontra `npm`, mesmo com os diretórios do Node/npm explicitamente no PATH herdado. Classificado como limitação do ambiente/subprocesso Vercel local (não dos scripts do projeto); `npm run build` passa. Nenhum deploy foi executado; validar o Preview remoto após push.
- Gates locais finais: `npm test` passou (27 cliente, 709 servidor/91 arquivos e validação de mídia 27/24/0); lint passou com 5 warnings Fast Refresh conhecidos; `npm run build` passou; três audits (raiz/cliente/servidor) com 0 vulnerabilidades; `npm run cap:sync` passou com a flag acima; `git diff --check` passou com avisos CRLF apenas. Bundle ~774 kB, `eval` em lottie-web e import dinâmico inefetivo do Capacitor continuam como warnings de build.
- Smokes realizados: migration list/dry-run, SQL de objetos/RLS/grants/RPCs e sanity das 24 fichas no banco real; testes automatizados cobrem fluxos de idempotência, player/treino, atividades/lembretes, MyPlant e nutrição. Não houve sessão QA para login/logout/relogin nem teste visual autenticado; nenhum device/simulador para Android/iOS/Web Push. INP real continua sem medição. Esses itens ficam como follow-up, sem risco conhecido aos dados que impeça push da feature branch.
- Vercel local/Preview ainda pendente de validação remota após o push. Nenhum segredo, build ou diretório temporário foi adicionado; a exclusão preexistente do arquivo de prompt foi mantida. Nenhuma versão/tag/release/deploy foi criada.

### Validação remota após push

- Primeiro commit de implementação `69ce3e9b18e9d3678269cdeaea1570cab98a661f` foi enviado para `feat/core-trustworthy-flows` (sem PR/merge). O workflow CI não roda automaticamente em push de feature branch; foi iniciado manualmente (`workflow_dispatch`, run `35889337498`) no mesmo commit.
- CI remoto terminou verde em 2m23s: install, lint, test e build aprovados. Anotações de lint foram os 5 warnings Fast Refresh conhecidos; sem falha. O aviso futuro do runner `ubuntu-latest` também foi apenas informativo.
- Check Vercel do commit terminou `success`; deployment de branch ficou `READY` em alvo Preview. A URL redireciona para SSO Vercel (HTTP 302), portanto o conteúdo e `/api/health` não ficaram acessíveis sem sessão QA; nenhum teste autenticado foi declarado. O build remoto de Preview passou, embora o CLI Vercel local falhe no PATH do subprocesso Windows descrito acima.
- Nenhum deploy de produção, PR, merge, tag ou release foi feito. INP real, login/logout QA e validação de device/push continuam follow-ups.

## Verificação final na main — 24/09/2026

- A base foi `main` em `f0db2af` (`fix: polish responsive UI consistency`). As alterações locais e os stashes existentes foram preservados; a exclusão preexistente do prompt mestre não foi alterada.
- O projeto Supabase `Evolyn Core Quest` (`bhjpxkrqwllmtctqymhh`) está `ACTIVE_HEALTHY`. CLI vinculada listou **85 migrations locais e remotas alinhadas**; `db push --linked --dry-run` retornou `upToDate=true`, sem migrations pendentes. As duas migrations adicionais `20260924225506_myplant_water_active_day_atomic` e `20260924235453_workout_completion_progression_atomic` também constam no histórico remoto.
- Ajustes de persistência nesta rodada: hidratação e Dia Ativo são gravados na mesma transação; falha ao buscar o snapshot posterior não transforma rega confirmada em falha. A conclusão de treino marca a progressão junto ao histórico, permitindo retry sem pular ou avançar duas vezes um ciclo/plano. Quantidades importadas nulas, inválidas ou incompatíveis ficam em revisão explícita no editor alimentar. O gate de encoding foi incluído no CI. O card compacto “Recomendado para hoje” foi mantido, e “Adaptar treino”/“Trocar treino” usam duas colunas de mesma largura quando ambos aparecem.
- Gates locais: `git diff --check` passou; `npm run lint` passou sem erros (5 avisos Fast Refresh conhecidos); `npm test` passou com cliente **45/45** e servidor **715/715**; os testes do cliente passaram em três execuções; `npm run build` passou; audits root/cliente/servidor = **0 vulnerabilidades**; validação de mídia (27 mapeados/24 arquivos/0 erros), integridade de áudio e verificação de encoding (848 arquivos) passaram. `npm run cap:sync` passou com `NODE_OPTIONS=--experimental-strip-types` somente no processo do comando.
- Chunk principal atual: **774,31 kB minificado (220,34 kB gzip)**; referência anterior aproximada de 775,8 kB, redução de ~1,5 kB (~0,2%), sem alegar ganho material. Avisos de build continuam separados: chunk >500 kB, `eval` em `lottie-web` e import dinâmico do Capacitor que não cria chunk próprio. INP real não foi medido.
- Revisão visual autenticada não executada: nesta máquina não havia Chrome CDP/API QA acessíveis nem sessão sintética; sem screenshots. Permanecem sem validação visual Início, Atividades, Treino/player, Alimentação e MyPlant nos viewports 320, 390, 430, 768 e 1440 px; também não foram visualmente conferidos os seis volumes de copo, disclosures abertos e simetria dos CTAs. Não se declara aprovação visual.
- Não houve smoke autenticado de APIs/login/logout, nem validação em dispositivo/simulador Android/iOS ou Web Push. O build Vercel local falhou anteriormente no subprocesso Windows por PATH de `npm`. Após o push da implementação `2da1af756b07c7b3017ba2b470cb368091ee3026`, o CI remoto (run `36076729553`) concluiu verde em 2m25s e o check Vercel concluiu `success`; o GitHub registrou deployment automático em Production (`6650877479`). Não executei `vercel --prod`; nenhum release ou tag foi criado. O status de deployment não substitui smoke autenticado nem revisão visual, que seguem pendentes.
