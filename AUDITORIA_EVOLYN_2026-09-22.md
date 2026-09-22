# Auditoria Evolyn — Treino, Atividades e Alimentação

Data: 22/09/2026. Repositório: [RDEsley/Evolyn-Core-Quest](https://github.com/RDEsley/Evolyn-Core-Quest). Base examinada: `main`, commit [`c92c9691fca574116a6f2b6358feafc1f568b846`](https://github.com/RDEsley/Evolyn-Core-Quest/commit/c92c9691fca574116a6f2b6358feafc1f568b846), de 18/09/2026. Versão declarada: 0.8.1.

## Parecer

O Evolyn tem uma base aproveitável: catálogo de exercícios, player com recuperação de sessão, rotinas, registros alimentares com snapshots, favoritos, importação e regras econômicas no servidor. A atualização mais valiosa é tornar essas funções confiáveis e coerentes entre si. Acrescentar mais cartões e mais recomendações antes disso aumentaria a superfície de erro.

Há defeitos concretos que comprometem a confiança do usuário: quantidades desaparecem ao importar alimentação; refeições recomendadas podem contrariar o perfil vegano; números genéricos de atividades são apresentados como quilômetros; recordes misturam repetições e segundos. Também existem lacunas de validação e recuperação de operações que precisam de testes de integração antes de afirmar que registros e recompensas são consistentes.

Minha recomendação é priorizar: integridade dos dados e do histórico → recomendações consistentes → fluxos cotidianos simples → acabamento visual. O prompt acompanhante transforma essa ordem em tarefas e critérios verificáveis.

## O que foi e não foi verificado

- Consultei a árvore do repositório e reuni 450 arquivos selecionados de código, testes, migrações e documentação, além de leituras pontuais. Li os fluxos principais e seus contratos; isso não equivale a revisar manualmente cada linha de todo o repositório.
- Examinei o CI associado ao commit e executei pequenos casos diretamente em funções puras de domínio. Os resultados reproduzidos aparecem abaixo.
- Consultei fontes primárias sobre atividade física, treinamento, alimentação, estimativas energéticas e segurança do banco.
- Não alterei o repositório, não apliquei migrações e não publiquei uma versão.
- Não executei a suíte completa local, não naveguei em uma sessão autenticada de produção, não consultei os dados reais do Supabase e não testei um aparelho Capacitor. Portanto, esta é uma auditoria de código, contratos e evidências de CI, com reprodução de casos de domínio; não é uma certificação de funcionamento integral em produção.

Classificação de evidência: **R** = reproduzido executando função pura; **C** = comportamento diretamente visível no código; **I** = consequência que exige integração/concorrência para confirmar; **CI** = resultado observado no GitHub Actions. P0 indica correção prioritária antes de tratar a área afetada como confiável; não significa que ocorreu um incidente em produção. P1 indica defeito relevante; P2 indica melhoria de produto.

## Estado da verificação automatizada

No [run 35391142374](https://github.com/RDEsley/Evolyn-Core-Quest/actions/runs/35391142374), associado à base examinada:

| Verificação | Evidência |
|---|---|
| Lint | Passou. |
| Validação das mídias | 27 mapeamentos, 24 arquivos, zero erros. |
| Testes do cliente | 9 arquivos e 27 testes passaram nas asserções, mas houve erro assíncrono não tratado. |
| Resultado de `npm test` | Falhou com `EnvironmentTeardownError`, envolvendo importação após encerramento do ambiente. |
| Testes do servidor e build | Não foram concluídos por esse fluxo: a falha anterior impediu a sequência. |

O encadeamento passa por `AppBootGate.tsx` → `AuthScenePage` → `AuthScene` → `react-router-dom`. `client/src/components/auth/AppBootGate.tsx` dispara imports no carregamento do módulo sem aguardar seu término; o teste usa timers falsos. Essa é uma pista concreta para uma correção restrita do ciclo assíncrono, não prova de que toda a inicialização precise ser reescrita. Não seria correto chamar esse CI de verde apenas porque as 27 asserções passaram.

## Achados de Alimentação

| ID / prioridade | Evidência e impacto | Correção necessária |
|---|---|---|
| N01 / P0 / R+C | `shared/nutrition/plan-import.ts`: a limpeza inicial remove dígitos junto com marcadores. `150 g de arroz` vira `g de arroz`; `2 ovos` vira `ovos`; quantidade e unidade ficam nulas. | Separar marcadores de lista de quantidades; preservar a linha original, decimais, unidade e tamanho da porção. |
| N02 / P0 / R+C | `shared/nutrition/recommendations.ts` estima macros por trechos do nome; um alimento desconhecido recebe 100 kcal, 4 g de proteína, 12 g de carboidrato e 3 g de gordura. Porções importadas não governam o total. | Usar alimento identificado, porção e dados de origem. Informação ausente deve permanecer desconhecida. |
| N03 / P0 / C | O plano importado perde quantidades na recomendação, pode ser truncado ao tamanho do pool e é convertido novamente em nomes. `NutritionRecommendedPlan.tsx` busca por nome, aceita o primeiro resultado e inicia quantidade 1. Ao registrar, descarta linhas sem `food_id`. | Manter identidade e porções ponta a ponta; resolver pendências antes de salvar; nunca registrar parte silenciosamente. |
| N04 / P0 / R+C | Perfil vegano com pin de frango devolve frango e prato com frango. Filtros variam entre pins, combinações, catálogos e receitas. | Uma regra de elegibilidade aplicada a toda fonte e substituição, com tratamento explícito de ingrediente desconhecido. |
| N05 / P1 / R+C | `shared/nutrition/targets.ts`: clamps podem anular o objetivo. No caso descrito adiante, ganhar e manter resultam em 2.000 kcal, abaixo do TDEE estimado de 2.063. A função também estima emagrecimento para 14 anos. | Rever o modo estimado e sua elegibilidade; preservar modo manual e sem metas; não apresentar um número contrário ao objetivo como personalizado. |
| N06 / P1 / C+I | Perfil: `null` e ausência não têm semântica consistente para limpar metas; reestimativa sem objetivo pode cair em manutenção; preferências sofrem leitura e regravação do objeto inteiro. O wizard pode trocar meta manual por estimada. | PATCH parcial, campos finitos, objetivo atual como fallback e transição explícita de modo; teste de edições concorrentes. |
| N07 / P0 / C+I | `/logs/batch` valida e ecoa `idempotency_key`, mas não a usa como identidade durável da operação. Inserção e remoção do estado “pular” são etapas separadas. Receitas/repetição contêm inserções em laço. | Operação transacional e idempotente, inclusive em falha após commit e perda da resposta. |
| N08 / P1 / R+C | `resolveServingMultiplier` transforma quantidade negativa em 1. Atualização pode manter `grams` anterior e ignorar a nova quantidade; alterações no catálogo podem interferir no recálculo de registros históricos. | Validar no servidor e definir uma base de porção imutável por registro. |
| N09 / P1 / C+I | `NutritionPage.tsx`: rollback repõe o dia inteiro; respostas fora de ordem podem apagar sucesso posterior. Falha ao obter perfil pode parecer primeiro acesso. Falha no dia anterior pode bloquear o dia atual. | Estados de erro distintos, reconciliação por operação e revalidação autoritativa; atualização na virada do dia. |
| N10 / P1 / C | Conclusão de refeições pode contar tipos fora do planejamento; período pode penalizar dias anteriores à configuração. Ausência de registro não comprova jejum nem ingestão zero. | Métricas de registro com denominador honesto, período explícito e estados desconhecidos. |
| N11 / P1 / C | `composite-foods.ts` deriva composição por nome; componentes incompletos e dupla contagem são riscos quando prato e ingredientes coexistem. | Receitas por IDs, sem somar simultaneamente o prato e sua expansão. |

Arquivos de entrada: `client/src/pages/NutritionPage.tsx`, `client/src/features/nutrition/{NutritionRecommendedPlan,NutritionSetupWizard,NutritionFoodPicker,NutritionMealComposer}.tsx`, `shared/nutrition/{recommendations,plan-import,targets,macros,composite-foods,recipe-suggestion}.ts`, `server/src/routes/nutrition.ts`, `server/src/repositories/nutrition-repository.ts` e `server/src/services/nutrition-meal-reward.ts`.

## Achados de Treino

| ID / prioridade | Evidência e impacto | Correção necessária |
|---|---|---|
| T01 / P1 / C | `recentExerciseContext` limita o histórico a 12 entradas; o mesmo conjunto calcula a semana de progressão. Com frequência de 5–7 sessões, a semana 4 se torna inalcançável. Entradas antigas ou múltiplas no mesmo dia distorcem a ideia de progressão. | Separar janela de variedade de progressão; contar dias/sessões válidos e usar evidência de conclusão e esforço. |
| T02 / P1 / C | `profile.intensity` é mapeado para iniciante/intermediário/avançado para escolher exercícios. Desejar intensidade alta não comprova habilidade. | Separar experiência física de intensidade desejada e XP; adotar fallback conservador para perfis sem experiência. |
| T03 / P1 / C+I | Há filtro forte na recomendação abdominal, mas a busca geral e a similaridade não aplicam por si todas as restrições. Pins também podem ultrapassar o número-alvo do treino. | Política única no fluxo guiado, validada em recomendação, pins e trocas; pins ocupam vagas, não criam volume ilimitado. |
| T04 / P1 / C | `TrainingPage.tsx`, aproximadamente linhas 352–358, substitui descanso por `globalDescanso` em recomendações/presets. A rota de perfil normalmente sincroniza o descanso global, portanto o problema aparece quando os valores divergem, não em todos os treinos. | Definir precedência visível: descanso de cada item prevalece; substituição global só por ação explícita. |
| T05 / P1 / R+C | `sanitizeAbTrainingProfileV2` aceita dias fracionários; descanso textual inválido pode virar `NaN` e depois `null` no JSON. | Validar inteiros, valores finitos, limites e enums, retornando erro legível. |
| T06 / P1 / C+I | Efeitos de preset/recomendação podem repor seleção/draft após interação. O player usa decrementos por intervalo e tem risco de desvio após suspensão da aba. | Proteger rascunho e resposta mais recente; relógio e pausa explícitos, com recuperação testada. |
| T07 / P1 / C | A conclusão preenche medidas realizadas com valores prescritos e usa estimativa temporal de repetições. | Separar prescrito, concluído e informado; não apresentar estimativa como medição. |
| T08 / P1 / R+C | Recordes agrupados apenas por slug comparam repetições e segundos. Caso reproduzido apresenta “30 → 45 segundos” quando o anterior era 30 repetições. | Identidade de recorde inclui modalidade e unidade; preservar histórico. |
| T09 / P0 / C+I | `/workouts/complete` faz validação superficial e aceita metadados/números do cliente; exercício desconhecido pode receber UUID gerado. | Validar catálogo, modos, números e ownership no servidor; relato de exercício não é telemetria comprovada. |
| T10 / P0 / C+I | Histórico, avanço de ciclo e recompensa são etapas separadas. Nos caminhos de repetição de `completion_id`, finaliza-se recompensa sem repetir o avanço que pode ter falhado. | Conclusão transacional ou retomável com marcadores duráveis por efeito. |
| T11 / P0 / C+I | Na recuperação de uma conclusão ainda sem recompensa, o dia da ação e o dia do prêmio podem divergir: active-day usa histórico; premiação pode usar “agora”. O risco é a falha parcial atravessando meia-noite. | Vincular efeitos ao dia persistido; testar recuperação tardia. Um histórico já finalizado tem proteção existente: não afirmar que toda repetição duplica XP. |
| T12 / P2 / C | Wizard exige escolhas como som antes do benefício. Mensagens de distribuição muscular e jornada podem parecer avaliação física ou confundir o cultivo com MyPlant. | Configuração essencial curta, som opcional, resumo semanal factual e linguagem compatível com treino abdominal. |

Arquivos de entrada: `client/src/pages/{TrainingPage,PlayerPage}.tsx`, `client/src/components/training/AbTrainingProfileWizard.tsx`, `server/src/services/{recommendation,abdominal-recommendation}.ts`, `server/src/utils/ab-training-profile.ts`, `server/src/routes/workouts.ts`, `server/src/routes/users.ts`, `shared/{ab-training-profile,similar-exercises,personal-records}.ts`. Funções e caminhos devem ser reconfirmados no HEAD antes da implementação.

## Achados de Atividades

| ID / prioridade | Evidência e impacto | Correção necessária |
|---|---|---|
| A01 / P1 / C | `ActivityDetailsSheet.tsx` inicializa apenas o primeiro horário e reconstrói o agendamento ao salvar. Editar o nome pode perder horários extras, período e data única. | Preservar estrutura completa; alterar somente os campos realmente editados. |
| A02 / P1 / C | `TodayTab.tsx` envia valor em `metrics.valor`; o caminho não preenche os campos tipados esperados pelas análises. Decimal com vírgula também precisa de tratamento. | Contrato explícito de valor/unidade/duração, com normalização pt-BR no cliente e validação no servidor. |
| A03 / P1 / R+C | `shared/activities/insights.ts` soma valores positivos genéricos como distância. Três registros de leitura com valor 20 geram “Você caminhou 60 km”. | Insights exigem tipo e unidade compatíveis; dados genéricos não são distância nem caminhada. |
| A04 / P1 / C | Horário de insights usa `getHours()` e pode refletir timezone de execução, não São Paulo. A janela interna também não impõe limite inferior em todos os casos. | Recorte temporal explícito e helpers do timezone oficial. |
| A05 / P1 / R+C | Consistência usa denominador fixo 30. Uma atividade criada hoje, concluída hoje, retorna 3%. Esse número é frequência de calendário, não adesão à agenda. | Nomear corretamente ou calcular oportunidades previstas após criação, sem inventar agendas históricas. |
| A06 / P1 / C | A agenda gera ocorrências por horário, mas conclusão/economia são por atividade/dia. | Uma linha diária por hábito avulso com vários lembretes, preservando o contrato atual e o contexto separado de cada rotina; não fingir múltiplas conclusões independentes por horário. |
| A07 / P1 / C+I | Abertura direta de edição pode avaliar atividade antes do carregamento e perder a intenção. Reconciliação e desfazer precisam de cenários de respostas invertidas. | Aguardar resolução do carregamento, manter intenção e exibir erro recuperável. |
| A08 / P0 / C+I | Rotas de edição de logs aceitam objeto de métricas; o fluxo econômico também usa marcadores como `routine_bonus_xp`. Permitir escrita de metadados reservados quebra a fronteira entre usuário e servidor. | Allowlist de campos editáveis em todos os aliases; marcadores econômicos protegidos e efeitos idempotentes. Exploração em produção não foi executada. |

Arquivos de entrada: `client/src/pages/ActivitiesPage.tsx`, `client/src/features/activities/{ActivityDetailsSheet,TodayTab,RoutineRunner}.tsx`, hook `useActivitiesData`, `shared/activities/{insights,consistency}.ts`, rotas/repositórios/serviços de atividades e RPCs correspondentes. A conclusão atômica existente e o teto diário são pontos positivos a preservar.

## Casos reproduzidos

As entradas abaixo foram executadas contra funções da base examinada, sem consultar perfis privados no banco. Os números do caso energético são uma fixture de teste, não uma recomendação alimentar.

| Entrada | Resultado observado | Resultado esperado após correção |
|---|---|---|
| Importar `150 g de arroz`, `100 g de feijão`, `2 ovos`, `0,5 kg de batata` | Quantidades/unidades perdidas; até a linha original é alterada. | Preservar 150 g, 100 g, 2 unidades e 0,5 kg, respectivamente. |
| Perfil vegano, almoço, pin `Frango grelhado` | Recomendação inclui frango. | Não recomendar ingrediente incompatível; explicar pin indisponível. |
| Importado desconhecido `Alimento desconhecido XYZ`, 900 g | 100 kcal e macros de fallback. | Item pendente, sem total nutricional inventado. |
| `resolveServingMultiplier({quantity:-1,serving_grams:100})` | 1. | Entrada inválida rejeitada na fronteira; nenhuma gravação. |
| Homem, 21 anos, 50 kg, 176 cm, fator 1,375 | BMR 1.500, TDEE 2.063; manter e ganhar: 2.000 kcal. | Estimativa coerente ou modo indisponível/manual, com motivo. Não usar este exemplo como prescrição. |
| Mesmo perfil, 14 anos, objetivo perder | Meta estimada de 1.810 kcal. | Não oferecer estimativa adulta de emagrecimento; diário continua disponível. |
| Mesmo slug: histórico 3×10 repetições, novo 1×45 segundos | “30 → 45 segundos”. | Métricas independentes; sem recorde cruzado. |
| Atividade Ler; três logs de valor 20 | “Você caminhou 60 km”, confiança alta. | Nenhuma alegação de distância. |
| Atividade com uma conclusão no período, criada hoje | 1/30 = 3%. | Não apresentar esse número como adesão à agenda. |
| Perfil de treino: dias `[1.5,2.5]`, descanso `"invalid"` | Perfil aceito, descanso serializado como null. | 400 com campos inválidos, sem persistência. |

## Atualização de produto proposta

| Área | Manter e melhorar | Remover ou tirar do caminho principal |
|---|---|---|
| Treino | Treino de hoje, tempo estimado honesto, explicação curta, troca elegível, player confiável, conclusão e histórico; descanso e esforço influenciam a próxima sugestão. | Escolha obrigatória de som, volume extra criado por pins, recorde entre unidades, promessa de avaliação muscular, repetição forçada por recompensa. |
| Atividades | Hoje como entrada, conclusão rápida, valor opcional com unidade, agenda preservada, rotina recuperável e progresso factual. | Quilômetros inferidos de números genéricos, penalização de dias não previstos e duplicação visual de lembretes como tarefas independentes. |
| Alimentação | Registrar/repetir/favoritar rapidamente; porções visíveis, metas opcionais, importação revisável, recomendações compatíveis com preferências e alimentos conhecidos. | Macros fictícios, associação automática ao primeiro resultado, registro parcial silencioso, linguagem de “nutricionista” sem procedência, novos controles de água concorrendo com MyPlant. |

Não proponho reescrever o app, adotar outra autenticação, acrescentar IA nutricional, scanner, código de barras, social ou um novo sistema econômico. Também não reativaria o pipeline legado de corpo inteiro como parte desta atualização. A recomendação deve reconhecer o alcance do catálogo abdominal atual.

## Fundamentação externa e limites

Estas fontes orientam decisões de produto; não validam clinicamente o algoritmo atual nem definem uma prescrição individual. Regras técnicas de retries, telas e estrutura dos dados são conclusões desta auditoria.

1. **ACSM, atualização de treinamento resistido, 17/03/2026:** [Resistance Training Guidelines Update](https://acsm.org/resistance-training-guidelines-update-2026/). Sustenta priorizar consistência, individualização e simplicidade; treinar até a falha e programas complexos não são requisitos universais. Aplicação: não confundir dificuldade, XP e qualidade; oferecer progressão compreensível. O catálogo abdominal não substitui trabalho de todos os grandes grupos musculares.
2. **OMS:** [Physical activity](https://www.who.int/news-room/fact-sheets/detail/physical-activity) e [guidelines](https://www.who.int/europe/publications/i/item/9789240014886). A distinção entre atividade física e outras atividades diárias impede transformar leitura em exercício. As metas populacionais não devem virar cobrança automática ou alegação de cobertura por um treino de abdômen.
3. **CDC:** [Measuring Physical Activity Intensity](https://www.cdc.gov/physical-activity-basics/measuring/index.html). O teste da fala pode apoiar uma explicação opcional de esforço aeróbico. Não permite deduzir intensidade apenas de duração ou nome de uma atividade.
4. **Ministério da Saúde:** [Guias alimentares](https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/guias-alimentares). Orienta uma experiência que considere alimentos, rotina, preparo e contexto, sem reduzir alimentação a um placar de calorias.
5. **USDA:** [FoodData Central](https://fdc.nal.usda.gov/) e [API Guide](https://fdc.nal.usda.gov/api-guide/). Referência para dados alimentares com identificação e unidades. Priorizar dados já disponíveis e com procedência; não adicionar dependência remota obrigatória para registrar uma refeição. Não inventar identificadores de origem.
6. **NIDDK:** [Body Weight Planner](https://www.niddk.nih.gov/health-information/weight-management/body-weight-planner). A própria ferramenta delimita uso adulto e exclui gravidez/amamentação. A proposta de restringir o estimador de bem-estar do Evolyn é uma decisão conservadora de produto, não afirmação de uma proibição universal para toda ferramenta nutricional.
7. **Mifflin et al., 1990:** [artigo original](https://pubmed.ncbi.nlm.nih.gov/2305711/). A equação estima gasto de repouso; multiplicadores e objetivos adicionam hipóteses. Uma meta não deve ser apresentada como medida exata do gasto individual.
8. **Supabase:** [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security). `service_role` pode contornar RLS. Como o Evolyn usa JWT próprio no servidor, a autorização por usuário nas rotas e repositórios continua essencial. Não há evidência aqui de que todas as tabelas estejam expostas; o estado real do banco não foi inspecionado.

Consulta em 22/09/2026. Acesso público a uma tabela alimentar, inclusive brasileira, não deve ser interpretado automaticamente como licença para copiar dados em massa. O trabalho recomendado não depende dessa importação.

## Ordem de execução e condição de entrega

1. Revalidar HEAD e recuperar o CI sem enfraquecer testes.
2. Fechar validação, idempotência, ownership e proteção dos efeitos econômicos.
3. Corrigir identidade/porções/restrições de Alimentação e métricas/agendas de Atividades.
4. Corrigir recomendação, progressão, descanso e conclusão de Treino.
5. Simplificar as três telas dentro do design existente.
6. Executar integração com banco de teste, concorrência, virada do dia, fluxo autenticado, lint, testes e build.

O prompt mestre contém o detalhamento para executar essa sequência. Ele reduz decisões em aberto e inclui checkpoints para modelos com contexto menor. Nenhum prompt garante ausência absoluta de retrabalho: migrações reais, infraestrutura e comportamento de produção ainda precisam ser verificados.
