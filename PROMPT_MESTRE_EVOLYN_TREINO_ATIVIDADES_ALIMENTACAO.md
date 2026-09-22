# PROMPT MESTRE — Atualização confiável do Evolyn

## Como usar

Envie este arquivo inteiro ao agente de programação com acesso ao repositório `RDEsley/Evolyn-Core-Quest`. O texto é autossuficiente; o relatório de auditoria é complementar. A tarefa abaixo é implementar e verificar as mudanças, não apenas produzir outro plano. Execute sequencialmente e registre checkpoints para conseguir continuar após redução de contexto.

Base da auditoria: `main`, commit `c92c9691fca574116a6f2b6358feafc1f568b846`, 18/09/2026; auditoria em 22/09/2026. Reconfirme o HEAD: não reverta melhorias posteriores para reproduzir a base antiga. Se um defeito já foi resolvido, verifique a solução e marque o item como atendido com evidência.

---

## 1. Missão e resultado esperado

Você é responsável por melhorar o Evolyn existente, com foco em Treino, Atividades e Alimentação. Entregue código funcional, migrações necessárias, testes relevantes, documentação curta e evidências de execução. Preserve o produto e a identidade visual.

Prioridades, nesta ordem:

1. Registros corretos, autorização, validação e efeitos econômicos únicos.
2. Recomendações que respeitem dados, preferências, restrições e o alcance real do catálogo.
3. Fluxos rápidos, recuperáveis e compreensíveis nas três páginas.
4. Acabamento responsivo e acessível, sem acrescentar complexidade desnecessária.

Não se limite a mudar textos ou CSS para esconder defeitos de domínio. Também não transforme a tarefa em reescrita geral, troca de framework ou criação de novos módulos.

## 2. Regras do projeto a preservar

Leia `AGENTS.md` e os arquivos aplicáveis aos diretórios alterados, `docs/internal/README.md`, `docs/internal/NOTES.md`, as entradas recentes de `docs/internal/DEVLOG.md`, os três `package.json`, contratos compartilhados e migrações relacionadas. Se o HEAD divergir deste documento, preserve comportamentos novos válidos e registre a adaptação.

- Stack da base: React + TypeScript + Vite no cliente, Express no servidor, Node 22, PostgreSQL/Supabase, Capacitor e Vercel. Não migrar para Next.js.
- Autenticação própria com bcrypt/JWT. Não pressupor Supabase Auth ou introduzir políticas dependentes de `auth.uid()` sem uma identidade realmente integrada. O servidor usa `service_role`: toda consulta/mutação privada deve verificar o usuário autenticado.
- Nomes públicos: Evolyn, Treino, Atividades, Alimentação, MyPlant, XP, Streak, Folhas e Folhas douradas. Identificadores legados persistidos continuam legíveis. Não ressuscitar Abdoria, Dorias, Coins, Gems, Construtor, RPG ou AFK na interface.
- Rotas canônicas: `/treino` e `/alimentacao`; preservar a rota atual de Atividades e seus deep links. Perfil continua acessível pelo avatar.
- Dia oficial: `America/Sao_Paulo`, via helpers existentes. Timezone do dispositivo é relevante para notificação, não redefine XP, streak, histórico ou o dia da alimentação.
- Ações válidas passam pelo mecanismo existente de `recordValidDailyAction`, em `server/src/services/active-day.ts`. Não criar um contador paralelo de streak.
- Preservar economia documentada: atividades full 20 XP, minimum 10 XP, teto de atividades 100 XP/dia, bônus de rotina existente e primeiro treino diário de 100–150 XP fora desse pool. Reconfirmar regras atuais antes de codificar. Não alterar coeficientes, introduzir novas recompensas ou pagar novamente por retry, edição ou exclusão.
- Alimentação mantém a recompensa existente de 100 Folhas por conclusão elegível das refeições planejadas, via claim único por usuário/dia. Pular refeição não equivale a registrá-la nem a cumprir a recompensa. Preservar regras de claims existentes.
- Recompensa é calculada no servidor; cliente não escolhe XP, bônus, dia econômico ou status de finalização.
- Preservar MyPlant, sua hidratação, artes, itens, sons e inicialização. Não criar outro controle de água em Alimentação. Corrigir boot somente no necessário para resolver o defeito de teste descrito.
- Catálogo atual focado em abdômen e peso corporal. Preservar leitura de treinos legados de corpo inteiro, sem reativar a geração antiga nem prometer um programa completo para todos os grupos musculares.
- Preservar histórico, favoritos, treinos salvos, atividades, rotinas, planos importados, preferências e configurações de notificação. Não mover atividades/rotinas para `preferencias`.
- Migrações anteriores são imutáveis: acrescentar migrations. Preferir mudanças aditivas e compatibilidade explícita durante transição.
- Não executar reset, seed, alteração em massa ou migração contra produção. Usar banco local ou ambiente de teste identificado. Não registrar segredos, tokens ou dados pessoais nos artefatos.
- Não fazer deploy, merge, release, tag ou mudança de versão automaticamente. Preparar mudanças revisáveis; publicação depende da autorização da conversa de execução.
- Não apagar trabalho prévio, desativar testes, afrouxar TypeScript/lint ou usar `any` para esconder incompatibilidades.
- Não adicionar LLM no app, OCR, scanner de comida, código de barras, social, assinaturas, novo provedor de autenticação ou serviço pago. Reusar catálogo e infraestrutura existentes.

## 3. Método de execução para evitar retrabalho

Trabalhe nas etapas 0–9 abaixo. Antes de editar uma função, leia seus chamadores, contrato de API, persistência e testes existentes. Corrija a causa no nível certo; não crie um segundo cálculo no componente para compensar um cálculo errado no servidor.

Mantenha `docs/internal/EVOLYN_CORE_UPGRADE_CHECKPOINT.md` com:

```text
HEAD inicial / branch de trabalho:
Etapa atual:
Itens resolvidos e testes que demonstram isso:
Decisões de contrato ou migração:
Arquivos alterados:
Comandos executados e resultado real:
Bloqueios de ambiente / validações pendentes:
Próxima ação concreta:
```

Atualize ao terminar cada etapa. Se o contexto acabar, leia esse arquivo, o diff e os testes relevantes; continue do ponto registrado. Não recomece a auditoria inteira. Não precisa parar para pedir autorização entre etapas reversíveis já cobertas pela tarefa.

Use `rg`/`rg --files` para encontrar símbolos. Os caminhos indicados são pontos de entrada, não uma lista fechada de arquivos permitidos. Evite refatorar áreas sem relação com o problema. Reutilize validadores, hooks, transações e componentes existentes quando atendam ao contrato.

Quando houver bloqueio externo, conclua o que pode ser feito, registre exatamente a validação bloqueada e não declare a etapa verificada. Um teste pulado por falta de banco não vale como teste aprovado.

## 4. Etapa 0 — Baseline, contratos e recuperação do CI

1. Confira status do git, branch e instruções locais; preserve alterações preexistentes. Crie uma branch de trabalho se necessário, sem reset destrutivo.
2. Faça instalação reprodutível conforme os lockfiles e o CI. Na base auditada:

```bash
npm ci --ignore-scripts
npm ci --prefix client
npm ci --prefix server
npm run lint
npm test
npm run build
```

Execute separadamente e registre os resultados; não conclua que build passou se não chegou a ser executado. Examine diffs de arquivos gerados pelo lint/postinstall e evite alterações de versão sem relação com a tarefa.

3. Confirme o erro conhecido em `client/src/components/auth/AppBootGate.tsx` e `.test.tsx`. Há imports de `DashboardPage`/`AuthScenePage` disparados no carregamento do módulo; o CI da base teve `EnvironmentTeardownError` após 27 testes do cliente aprovarem suas asserções. Corrija o ciclo de vida/preload e a limpeza dos testes de maneira restrita. Imports assíncronos devem ter tratamento e término previsível; testes devem restaurar timers e desmontar efeitos. Apenas acrescentar um catch ou silenciar unhandled errors não comprova solução.
4. Preserve o comportamento de cold start, timeout e ausência de splash em refetch/navegação. Não redesenhar boot, AuthScene nem MyPlant.
5. Monte no checkpoint um mapa curto dos contratos: completar treino; completar/editar atividade; concluir rotina; perfil nutricional; registrar/editar/excluir alimentação; banco/RPC usados por cada um.

Aceite: baseline conhecido, erro reproduzido ou ausência comprovada no HEAD, suíte sem erro assíncrono não tratado e nenhum gate desativado.

## 5. Etapa 1 — Validação, autorização, datas e idempotência

### 5.1 Validação comum

- Validar no servidor todos os IDs, enums, arrays, datas e números vindos do cliente. Número deve ser finito; inteiro onde aplicável. Diferenciar ausente, zero válido e inválido. Rejeitar `null` indevido, negativo, string malformada e campo conflitante com 4xx legível.
- Limites de séries/repetições/tempo/porção devem vir dos contratos e do catálogo existentes; consolidá-los quando duplicados. Documentar limites adicionais necessários para evitar payloads absurdos, sem apresentá-los como limites clínicos.
- Validar datas de calendário reais, não só formato `YYYY-MM-DD`. Calcular dia no servidor com helpers oficiais. Não confiar no timezone do navegador.
- Ownership obrigatório em consulta, edição, exclusão, favoritos, receitas privadas, planos, logs, histórico e chaves de idempotência. Testar usuário A tentando usar IDs de B.
- Não devolver stack/SQL ou dados internos ao cliente. Logs técnicos devem trazer operação/ID de correlação, sem corpo alimentar ou dados de saúde completos.

### 5.2 Contrato de idempotência

Reusar infraestrutura equivalente existente antes de criar uma nova. Para operações de conclusão e inserção, implementar identidade durável com estes comportamentos:

| Situação | Resultado exigido |
|---|---|
| Mesmo usuário, operação, chave e payload | Mesmo resultado persistido; nenhum novo log, XP ou avanço. |
| Mesma chave com payload diferente | 409; não substituir operação anterior. |
| Dois requests simultâneos com mesma chave | Uma operação efetiva; ambos recebem resultado coerente. |
| Commit concluído e resposta perdida | Retry encontra resultado; não repete efeitos. |
| Falha antes de commit | Nenhum estado parcial visível; retry pode executar. |
| Efeito em serviço separado falha depois do dado principal | Marcador durável permite retomar apenas efeitos pendentes. |
| Usuários diferentes usam a mesma chave | Isolamento por usuário; nenhum vazamento de resultado. |

Chave única deve incluir usuário e tipo de operação. Guardar hash do payload canônico e resultado/identidades persistidas quando necessário. Não depender de debounce, ref em memória, lock JavaScript de um processo ou intervalo de cinco segundos.

Cliente gera a chave antes da primeira tentativa e mantém a mesma em retry/reload até confirmar resultado. Escopar pendências ao usuário e operação; limpar ao concluir e ao trocar de conta conforme política de sessão. Não armazenar desnecessariamente detalhes sensíveis. Uma ação realmente nova recebe chave nova.

### 5.3 Alimentação atômica

Pontos de entrada: `server/src/routes/nutrition.ts`, `server/src/repositories/nutrition-repository.ts`, `client/src/lib/api/nutrition.ts`.

- `/logs/batch` atualmente ecoa a chave sem idempotência durável. Corrigir batch, registro simples, receita e repetição de refeição para convergirem em uma operação de gravação confiável.
- Validar todos os alimentos visíveis e porções antes de gravar. Inserir todos os logs e remover o estado de refeição pulada na mesma transação. Não inserir receita ingrediente por ingrediente com sucesso parcial.
- Um único item inválido impede a operação inteira e identifica o item. Nada de filtrar inválidos e devolver sucesso silencioso.
- Reconciliar `recordValidDailyAction`/estado de recompensa de forma retomável. Preservar as regras existentes de elegibilidade: backfill não deve pagar a recompensa de hoje, apagar/recriar não deve pagar duas vezes.
- Diário pode permitir registro passado conforme contrato atual; não tratar uma data passada como ação alimentar de hoje. Data futura não entra como consumo realizado nem ativa recompensa. Não ampliar retroatividade econômica; manter o ledger existente e documentar a política exata nos testes.
- Exclusão/edição recalcula dados do diário, mas não torna uma recompensa já reivindicada novamente disponível. Não inventar débito de XP retroativo.

### 5.4 Treino atômico ou retomável

Pontos de entrada: `server/src/routes/workouts.ts`, `server/src/services/recommendation.ts`, `server/src/services/daily-workout-reward.ts` e migrações de recompensas diárias.

- Novo cliente sempre envia `completion_id` persistido com a sessão. Reutilizar identidade estável legada quando existir; se não houver identidade suficiente, responder 400 com código `completion_id_required` e orientação de atualização, preservando o rascunho no cliente compatível. Não inventar um ID diferente em cada retry nem deduplicar treinos por nome/data. Documentar essa transição de contrato e sua ordem de rollout.
- `/complete` deve resolver exercícios pelo catálogo autorizado, validar modo e medidas e persistir nomes/IDs/metadados canônicos. Não criar UUID de exercício desconhecido só para aceitar o request. Histórico legado permanece legível.
- História, avanço de ciclo/dia do plano, active-day e recompensa precisam ser transacionais ou ter efeitos independentes marcados como concluídos. Atualmente os caminhos de retry encontram o histórico e finalizam prêmio, podendo pular um avanço de ciclo que falhou. Corrigir essa lacuna.
- Dia econômico deriva da conclusão persistida e validada, não do relógio do retry. Conclusão ainda não finalizada às 23:59 e retomada às 00:01 de São Paulo não pode consumir o primeiro prêmio do novo dia nem rebaixar contadores atuais para o dia anterior.
- Persistir o valor sorteado do prêmio uma única vez, quando aplicável. Retry não sorteia novamente. Duas conclusões diferentes no mesmo dia não recebem ambas o prêmio de primeiro treino.
- Não afirmar que o servidor comprova execução física: ele valida um autorrelato e sua consistência.

### 5.5 Metadados econômicos de Atividades

Pontos de entrada: `server/src/routes/activities.ts`, `server/src/repositories/activities-repository.ts`, `server/src/services/activities/complete.ts` e respectivas RPCs.

- Proteger os dois aliases de edição: `/activities/logs/:id` e `/activity-logs/:id`.
- `metrics`, `note`, `value` e `duration_min` têm allowlist e validação. Cliente não pode criar, remover ou sobrescrever campos reservados como `routine_bonus_xp`, prêmio, finalização ou ownership.
- Preservar marcadores existentes no merge. Preferir estado econômico separado de metadados editáveis quando a migração for necessária, com backfill determinístico e sem novo pagamento.
- Preservar a conclusão atômica existente, bloqueio por perfil, teto diário, distinção minimum/full, prevenção de bônus repetido e guardas de rotina arquivada/inválida.

Aceite da etapa 1: testes de API e de banco demonstram atomicidade, concorrência, isolamento de usuário, falhas parciais, retries e virada do dia. Mock de RPC não comprova o comportamento SQL.

## 6. Etapa 2 — Alimentação com identidade, porções e importação fiéis

Arquivos de entrada: `shared/nutrition/{types,macros,plan-import,recommendations,composite-foods}.ts`, `server/src/services/nutrition-plan-import.ts`, repositório nutricional e `client/src/features/nutrition/{NutritionRecommendedPlan,NutritionFoodPicker,NutritionMealComposer}.tsx`.

### 6.1 Contrato único de item alimentar

Estender os tipos existentes, evitando um segundo modelo incompatível. Um item recomendado/importado deve preservar, conforme sua origem:

- ID estável da linha, bloco/refeição e origem (`catalog`, receita, importado ou usuário, usando enums já existentes quando possíveis).
- `food_id`/receita quando resolvido; nome é rótulo, não chave.
- Quantidade, unidade e base da porção. Suportar gramas OU número de porções identificadas; conversão exige gramas por porção conhecidas.
- Texto original, status de resolução e metadados de origem disponíveis.
- Dados nutricionais conhecidos e sua base. Campo desconhecido é `null`/estado explícito, nunca um total inventado ou um zero disfarçado.

Não é necessário criar novos campos com todos esses nomes: é necessário preservar essas informações. Reutilizar FoodRecord e o snapshot de log onde já atendem.

Regras de cálculo:

1. Uma função de domínio calcula porções/macros para preview e gravação; servidor recalcula autoritativamente.
2. `grams` e `quantity` não podem competir silenciosamente. Definir um modo de entrada; API rejeita ambiguidade ou exige modo explícito. UI mostra qual está ativo.
3. `150 g` de alimento com base 100 g multiplica valores por 1,5. `2 ovos` usa duas unidades apenas se a unidade estiver identificada; não tratar como 2 g.
4. Quantidade negativa, zero indevido, não finita ou conversão sem base não vira 1. Exibir erro e impedir gravação inválida.
5. Conservar precisão interna e arredondar na exibição; o total visível deve coincidir com o salvo dentro da precisão declarada.
6. Ao editar quantidade de log existente, escalar sua base nutricional registrada, sem recalcular silenciosamente pelo catálogo atualizado. Troca explícita de alimento cria nova base do item editado.
7. Um prato composto é o item pai OU sua expansão em ingredientes, nunca ambos no total. Receitas usam IDs/composição; não inferir ingredientes por substring do nome. Corrigir composições incompletas apenas com dados existentes verificáveis; caso contrário, marcar pendência.

### 6.2 Importador

Defeito conhecido: `line.replace(/^[-*•\d.)\s]+/, '')` remove quantidades antes do parsing.

- Reconhecer marcadores reais (`- `, `• `, `1. `, `1) `) sem consumir uma quantidade alimentar inicial. Preservar a linha bruta antes de qualquer normalização.
- Suportar decimal com vírgula/ponto, espaço opcional (`150g`), unidades longas antes das curtas e limites de palavra. Converter kg→g para cálculo sem destruir o texto original.
- Testar: `150 g de arroz`, `100 g de feijão`, `2 ovos`, `0,5 kg de batata`, `1. 150 g de arroz`, `• 2 ovos`, `1 fatia de pão`, `1/2 xícara de arroz`. Fração/medida doméstica sem conversão conhecida continua legível e pendente; não inventar gramas.
- Várias refeições do mesmo tipo precisam de IDs distintos. Não sobrescrever dois lanches porque ambos têm `meal_type=snack`.
- Não cortar itens importados ao tamanho do pool de sugestões. Não converter tudo em nomes nem transformar importação em pins genéricos.
- Matching não escolhe `searchResults[0]`. Automação só pode aceitar correspondência inequivocamente identificada, sem perder unidade; ambiguidade exige revisão da linha.
- Exibir preview por refeição, quantidade, unidade, alimento resolvido e pendências. Permitir corrigir associação e porção.
- O registro padrão exige todas as linhas resolvidas. Se oferecer registro parcial, a seleção dos itens excluídos deve ser explícita antes de confirmar, com totais parciais identificados; nunca descartar em silêncio.
- Preservar plano importado original. Trocas do dia são adaptações com indicação clara. Usar “Plano importado”; só mencionar origem profissional se houver dado explícito que a sustente, sem alegar validação clínica.

Aceite: os valores do preview e do diário persistido coincidem; duplicidade de blocos não perde linhas; alimentos não encontrados ficam pendentes; reabrir o plano preserva informação.

## 7. Etapa 3 — Restrições, metas e utilidade da Alimentação

### 7.1 Elegibilidade e recomendações

Arquivos: `shared/nutrition/{recommendations,recipe-suggestion}.ts`, rota de receitas, `NutritionRecommendedPlan.tsx`, `NutritionPage.tsx`.

Criar ou consolidar uma política de elegibilidade aplicada a catálogo, pin, favorito sugerido, combinação, receita, troca e fallback. Leitura do histórico não deve apagar alimentos que hoje conflitam com preferências.

- Vegano exclui ingredientes de origem animal; vegetariano exclui carnes/peixes; outras preferências usam seu significado real. “Sem lactose” não equivale a “sem leite” e não resolve alergia a proteína do leite.
- Ingredientes e restrições devem ter metadados verificáveis. Nome comercial/substring pode apoiar busca, mas não comprova ausência de alérgeno.
- Dado desconhecido não recebe selo de segurança. Com restrição incompatível ou não verificável, não apresentar o item como recomendação compatível; explicar a pendência e permitir revisar os dados.
- Pin não passa por cima da restrição. Manter salvo, mas não inserir no plano elegível; informar o motivo.
- Se faltam opções compatíveis, mostrar estado vazio útil e acesso ao registro manual. Não completar a lista com comida proibida ou macros fictícios.
- Receita “verificada” no catálogo não significa prescrição clínica nem compatibilidade com toda alergia.
- Sugestões usam IDs, porções e totais reais; devem ser estáveis para o mesmo contexto diário. Refetch não troca o almoço aleatoriamente; ação “Trocar” é intencional e obedece aos mesmos filtros.
- Priorizar sugestões executáveis a partir de preferências, favoritos/recentes e refeições existentes. Não criar orçamento, despensa, compras ou otimização nutricional clínica nesta tarefa.

### 7.2 Metas opcionais e estimativas honestas

Arquivos: `shared/nutrition/targets.ts`, perfil nutricional na rota/repositório e `NutritionSetupWizard.tsx`.

Preservar três modos: estimado, manual e sem meta. Registro, receitas, histórico e importação funcionam sem calorias-alvo. Não obrigar preenchimento corporal para usar um diário alimentar.

- Estimador genérico destina-se a adultos. Não gerar metas adultas de emagrecimento para menores de 18 anos. Explicar brevemente que gravidez/amamentação ou necessidades clínicas exigem orientação individual, oferecendo modo manual/sem meta. Não criar cadastro médico ou coletar diagnósticos nesta tarefa.
- Não presumir sexo biológico pelo nome/gênero. Inputs ausentes têm estado “não foi possível estimar”; não usar valores corporais fabricados.
- Fator de atividade deve ser explicitado; não derivá-lo de XP, páginas lidas ou número total de hábitos. Se houver default, identificar como hipótese e permitir correção.
- Não ampliar arbitrariamente os ajustes calóricos existentes. Para esta atualização, calcular candidato da fórmula atual e só apresentar estimativa quando a entrada for elegível, o candidato estiver dentro do envelope implementado e o objetivo continuar coerente após arredondamento. Se limites conflitarem ou inverterem/anularem a direção, devolver `unavailable` com motivo e oferecer manual/sem meta. Não fazer clamp silencioso para um número contrário ao objetivo; não chamar o envelope atual de limite clínico validado.
- Exemplo de regressão: homem 21 anos, 50 kg, 176 cm, fator 1,375 gera TDEE aproximado de 2.063. A implementação antiga devolve 2.000 tanto para manter quanto para ganhar. A correção deve informar indisponibilidade nesse conflito ou apresentar cálculo legitimamente revisto e documentado; nesta tarefa, adotar a indisponibilidade explícita, sem inventar novo protocolo.
- Manter valores intermediários testáveis e separar estimativa de gasto de meta desejada. UI usa “estimativa”, não “seu gasto exato”. Não sugerir compensar alimentos com exercício nem recalcular meta automaticamente por treino registrado.
- Se macros não fecharem por dado inválido, retornar erro/indisponibilidade; não zerar carboidratos para esconder resultado incoerente. Validar números finitos no modo manual sem alegar que um número tecnicamente válido é clinicamente apropriado.
- Editar refeições, horários ou preferências não muda meta manual para estimada. Somente uma ação explícita “Recalcular estimativa” pode substituir metas, com preview. Reestimativa usa objetivo atual quando ele não foi enviado.
- Semântica do perfil: campo ausente = manter; `null` = limpar somente quando permitido; valor = validar e atualizar. Preferências devem ser mescladas por chave na persistência, sem leitura/regravação vulnerável a perdas concorrentes.

### 7.3 Página de Alimentação

Ordem funcional desejada, usando componentes/design existentes:

1. Data e resumo do diário. Metas aparecem somente se configuradas; total incompleto tem rótulo de incompleto.
2. Refeições de hoje e ação principal de registrar, com recentes/favoritos/repetir acessíveis.
3. Sugestões contextuais opcionais; plano importado tem contexto de origem e revisão.
4. Histórico/progresso em área secundária, sem repetir indicadores.

- Distinguir loading, erro, vazio e configuração ausente. Falha de API de perfil não abre automaticamente o wizard como se a pessoa fosse nova.
- Dia anterior pode falhar sem bloquear o registro do dia atual. Sem internet, manter rascunho e permitir tentar novamente; não mostrar persistência concluída antes da confirmação.
- Excluir, pular e desfazer não podem restaurar um snapshot inteiro que apaga outra operação concluída. Usar reconciliação por operação, serialização adequada e refetch autoritativo protegido contra resposta antiga.
- Revalidar diário/perfil/recompensa afetados após mutação. Não deixar “pulado” junto de alimento registrado na mesma refeição.
- Atualizar “hoje” na meia-noite de São Paulo e ao voltar ao app. Se usuário escolheu uma data histórica, preservar a seleção; não misturar resposta de ontem no dia novo.
- Métricas distinguem refeição planejada, registrada, pulada e desconhecida. Não contar uma refeição extra como substituta de toda meta planejada. Não penalizar período anterior à configuração.
- Sem histórico da agenda alimentar, não reconstruir uma taxa antiga como se a agenda atual sempre tivesse existido. Mostrar contagem de registros ou período em que há dados confiáveis.
- Dia sem log é “sem registro”, não consumo zero. Médias indicam dias com registros; tendência de peso é descritiva e não diagnóstico/composição corporal.

Aceite: perfil vegano não recebe frango em nenhum ramo; modo sem meta é plenamente utilizável; metas manuais sobrevivem a edições; erros e concorrência não alteram refeições silenciosamente.

## 8. Etapa 4 — Atividades: agenda preservada e métricas verdadeiras

Arquivos: `client/src/pages/ActivitiesPage.tsx`, `client/src/features/activities/{ActivityDetailsSheet,TodayTab,RoutineRunner,RoutinesTab}.tsx`, `client/src/features/activities/useActivitiesData.ts`, `shared/activities/{insights,consistency}.ts`, rotas, repositório e serviços correspondentes.

### 8.1 Edição e modelo diário

- Corrigir `ActivityDetailsSheet`: editar nome/nota não altera `schedule.kind`, `once_at`, `period`, dias ou `times`. Inicializar o formulário com a estrutura completa; salvar patch dos campos alterados.
- Criador e editor compartilham validação de agenda. Validar horas reais, datas únicas, dias e repetição; preservar horários extras e IDs.
- Decisão desta atualização: na lista avulsa de Hoje, vários horários são lembretes do mesmo hábito diário, não várias tarefas que pagam XP. Mostrar uma linha diária por atividade com seus horários; concluir atualiza os lembretes visuais desse hábito. Essa simplificação visual não elimina logs legítimos nem muda o contexto de rotinas.
- Não converter silenciosamente agendas ou descartar horários armazenados. Não implementar um novo sistema de conclusão por ocorrência. Se o HEAD já tiver migrado explicitamente para ocorrências independentes com documentação e testes, preservar o contrato novo e registrar a adaptação.
- Aba Hoje continua entrada principal; filtros e rotinas permanecem acessíveis. Itens não previstos não devem parecer atrasados. Atividades flexíveis continuam registráveis.
- Abertura por deep link para edição aguarda conclusão da carga. “Não encontrado” só após resposta válida; falha mostra tentar novamente e mantém a intenção.

### 8.2 Valores e unidades

- Reconciliar `TodayTab` → `useActivitiesData.complete` → API → RPC → log → insights. Não enviar apenas `metrics.valor` se as métricas usam `value`/`duration_min`.
- Definir tipo da métrica e unidade explícitos usando campos existentes ou extensão mínima: contagem/unidade, páginas, duração, distância etc. Não inferir por qualquer valor positivo.
- Entrada pt-BR `1,5` vira 1.5 com validação; formatos ambíguos não viram `NaN` serializado como `null`. Servidor recebe número finito e unidade suportada.
- Normalizar distância para unidade canônica, conservando unidade de apresentação; nunca converter páginas/repetições em quilômetros.
- Nome da atividade não comprova modalidade física. Sem categoria confiável, pode haver “distância registrada” com unidade válida, mas não “você caminhou”. Ciclismo não vira caminhada.
- Logs antigos sem unidade suficiente continuam visíveis como registros legados; não inferir unidades retroativamente para fabricar estatísticas.

### 8.3 Consistência e insights

- Corrigir `buildDeterministicInsights`: janela fechada entre início e fim, timezone São Paulo e métricas tipadas. Somente dados suficientes geram uma frase factual; sem dado, omitir insight ou indicar insuficiência.
- Caso obrigatório: três logs de leitura de 20 páginas não geram “60 km”. Somar m e km corretamente; não duplicar minimum/full do mesmo evento.
- Separar frequência de calendário de adesão ao planejado. Se disser “adesão”, denominador são dias previstos após a criação e dentro da agenda historicamente conhecida; numerador são dias previstos concluídos, deduplicados.
- Agenda flexível sem meta: mostrar dias ativos/última realização; não atribuir falha nos outros dias.
- Alteração de agenda passa a valer prospectivamente. Manter versão/efetividade mínima necessária ou limitar a métrica ao período verificável. Não reconstruir 30 dias com a agenda atual sem evidência.
- Não fazer afirmação causal como “seu melhor horário” por poucas observações; rótulos descritivos e amostra explícita.

### 8.4 Rotinas e sincronização

- Preservar runner, atividades arquivadas/degradadas e regras existentes de progresso. A mesma Activity em duas rotinas mantém contexto por `routine_id`: concluir em uma não conclui a outra; conclusão avulsa não marca item da rotina. Não confundir essa identidade funcional com o teto econômico diário. Testar retomar após reload, sair/voltar, completar o último item e perder a resposta.
- Não duplicar o bônus, repetir celebração por refetch ou inserir logs extras para reconstruir UI.
- Reconciliar estado otimista com resposta canônica, incluindo upgrade minimum→full. Refetch antigo não desfaz conclusão nova; pendências de ontem não contaminam hoje.
- Arquivar usa o mecanismo atual com restauração quando suportada; não transformar remoção visual em exclusão destrutiva.

Aceite: agendas preservadas, métricas atravessam todas as camadas, estatísticas não inventam significado e nenhuma mudança aumenta indevidamente XP.

## 9. Etapa 5 — Treino: seleção, dose e progressão compreensíveis

Arquivos: `server/src/services/{recommendation,abdominal-recommendation}.ts`, `shared/{ab-training-profile,similar-exercises}.ts`, `server/src/utils/ab-training-profile.ts`, `server/src/routes/users.ts`, `client/src/components/training/AbTrainingProfileWizard.tsx` e `client/src/pages/TrainingPage.tsx`.

### 9.1 Perfil e elegibilidade

- `leve/moderado/evolyn` é preferência de esforço; não deve provar domínio de exercício avançado. Separar experiência física de intensidade e nível de XP. Reusar campo existente se semanticamente correto; caso contrário, acrescentar informação mínima opcional com migração/default conservador.
- Perfis legados não ficam bloqueados num novo onboarding. Sem experiência explícita, usar seleção conservadora e oferecer revisão simples. Não elevar dificuldade por gamificação.
- Dias da semana devem ser inteiros únicos 0–6; respeitar cardinalidade suportada pelo contrato do HEAD. Descanso, volume, séries e repetições exigem valores finitos dentro das faixas já suportadas. Payload `[1.5,2.5]` e descanso `"invalid"` retorna 400.
- Preservar restrições físicas existentes e itens bloqueados. Consolidar elegibilidade entre recomendação, substituição, pins e seleção guiada: ativo, não retirado, equipamento permitido, habilidade, contraindicações e exclusões.
- Hard filters precedem ranking. Nunca relaxar restrição física para completar quantidade. Se não houver exercício, explicar e reduzir/oferecer configuração; não inventar substituto.
- Similaridade por músculo não basta. Uma troca deve passar novamente pelos filtros e atualizar tempo/dose visíveis.
- Pins válidos ocupam vagas do limite do treino. Se excederem o limite, manter todos salvos, selecionar de forma determinística até a capacidade e informar excedentes. Não adicionar volume ilimitado nem apagar favoritos.
- Treino manual/salvo conserva autoria; mudanças no catálogo/restrições pedem revisão explícita antes de executar um item indisponível. Histórico passado permanece acessível.

### 9.2 Seleção e descanso

- Preferir variedade útil entre padrões disponíveis, sem aleatoriedade a cada refetch. Usar a janela recente para evitar repetição excessiva, não para provar progresso.
- Estimativa de duração inclui séries, execução estimada, lados, descanso e transição quando aplicável; rotular como estimativa. Não prometer caber em dez minutos ignorando descansos.
- Precedência: `item.descanso_seg` válido prevalece; fallback é descanso do perfil; fallback final é o default documentado. Uma mudança global só sobrescreve todos os itens após ação explícita identificada na tela.
- A rota de perfil normalmente sincroniza `descanso_padrao_seg`, mas `TrainingPage` pode sobrescrever doses quando os valores divergem. Testar especificamente item 45s/perfil global 30s: deve executar 45s, salvo override explícito.
- Selecionar preset, editar draft ou trocar exercício não pode ser revertido por efeito de refetch. Respostas antigas não substituem contexto novo; proteger usuário com estado dirty/identidade de plano.
- Mostrar explicação curta verdadeira: nível informado, tempo aproximado, restrições consideradas e motivo de eventual redução. Não usar justificativa genérica “ideal para você” sem relação com o cálculo.

### 9.3 Progressão sem a falsa semana de 12 históricos

Defeito atual: `recentExerciseContext(...,12)` também calcula `progressionWeek = min(4,1+floor(sessionCount/sessionsPerWeek))`. Com cinco ou mais dias, o teto da consulta impede chegar à etapa 4; o número também não representa uma semana real.

Decisão de produto para esta atualização:

1. Separar histórico recente usado em variedade do histórico necessário para progresso. Queries limitadas para desempenho não podem definir o total de sessões válidas.
2. Não chamar uma contagem de sessões de “semana”. Resumo semanal usa semana de calendário/dias reais de São Paulo; eventual progressão usa “etapa” com critérios explícitos.
3. Acrescentar feedback pós-sessão opcional: fácil / adequado / difícil, e sinal independente de dor/desconforto. Não obrigar resposta nem inferir “fácil” pela ausência.
4. Sem feedback confiável, manter dose atual dentro do perfil, sem escalada automática por número de logs ou XP.
5. Oferta de progressão depende de pelo menos duas sessões comparáveis, concluídas em dias distintos desde o último ajuste, ambas com feedback fácil e sem dor. Não oferecer mais de um ajuste em uma janela de sete dias. São heurísticas de produto conservadoras, não protocolo clínico validado; documentá-las como tal.
6. Progressão é proposta, não aplicação silenciosa. Usuário pode manter. Ao aceitar, aumentar apenas uma dimensão de dose de cada item elegível: +1 repetição por série OU +5 segundos em modo tempo, respeitando o máximo já definido para o exercício/nível. Não aumentar séries, quantidade de exercícios e dificuldade simultaneamente.
7. Sem margem dentro da faixa, manter e sugerir revisar perfil voluntariamente. Nunca promover habilidade automaticamente para liberar um exercício avançado.
8. Feedback difícil bloqueia aumento e oferece manter/reduzir dentro da faixa existente. Dor bloqueia proposta de progressão, permite interromper e orienta procurar avaliação se persistente; não diagnosticar nem prescrever reabilitação.
9. Salvar ajuste aceito de forma idempotente e considerar apenas sessões comparáveis após ele. Alteração de perfil que muda exercícios/dose invalida comparabilidade, preservando histórico.
10. Descanso é um estado válido. Se o plano não prevê treino hoje ou houve sessão recente com dificuldade/dor, apresentar contexto e opção de descanso/revisão; não incentivar uma sessão extra para buscar XP. Não impor um intervalo universal como prescrição médica.

Essas regras substituem a escalada automática defeituosa; não somá-las ao multiplicador antigo para dobrar progressão. Reutilizar histórico/perfil com extensões pequenas; não criar um motor de periodização genérico.

Aceite: frequência 2–7 não cria estágio impossível; repetir conclusão ou treinar várias vezes no mesmo dia não acelera progressão; feedback ausente/difícil/dor não aumenta carga; pins e trocas não contornam filtros.

## 10. Etapa 6 — Player, conclusão e recordes

Arquivos: `client/src/pages/PlayerPage.tsx`, armazenamento de sessão existente, `shared/personal-records.ts` e conclusão de treino no servidor.

- Modelar claramente preparar, executar, descansar, pausar, retomar e concluir usando a estrutura atual. Evitar vários timers concorrentes.
- Cálculo do tempo ativo deve usar referência de relógio, não apenas subtrair 1 a cada callback. Persistir fase/restante/índice e ID da sessão de modo compatível com o snapshot existente.
- Decisão: ao ocultar/suspender o app, pausar a sessão e registrar o restante; ao voltar, exibir “Retomar”. Não concluir série, exercício ou treino automaticamente durante ausência. Aplicar a exercícios e descanso para comportamento previsível. Tratar eventos web e Capacitor quando disponíveis.
- Testar timer com atraso de callback, background, pausa, refresh, troca de rota, mute e desmontagem. Limpar listeners, intervalos, áudio e efeitos; não reproduzir contagem/celebração novamente em retry.
- Som é opcional, com default existente/silencioso conforme preferências; seleção de som não é requisito para montar treino. Respeitar acessibilidade e autoplay do navegador.
- Ao concluir, diferenciar dose prescrita de execução informada/concluída. Não gravar automaticamente repetições planejadas como medida observada. Conclusão pode guardar o plano e status de séries, com feedback opcional; valores não informados permanecem desconhecidos.
- Tempo real de sessão, tempo de exercício e estimativa por repetições são métricas diferentes. Rotular cada uma e não usar estimativa como recorde medido.
- Recorde tem chave que inclui exercício, modo e unidade/critério. Comparar reps com reps e segundos com segundos. Definir o critério de séries/lados consistentemente; não somar ou duplicar lado sem explicação.
- Registros legados são lidos sem destruição; se sua medida é ambígua, não usá-la para anunciar novo recorde preciso.
- Conclusão mostra salvando, sucesso real ou pendência recuperável. Retry usa mesma `completion_id`; voltar/recarregar não duplica histórico, ciclo ou prêmio.

Aceite: caso 3×10 reps seguido de 45s não produz recorde cruzado; esconder app não termina treino; sessão sobrevive ao reload sem repetir pagamento.

## 11. Etapa 7 — Simplificação visual e acessibilidade

Aplicar depois de estabilizar contratos. Preservar linguagem visual, tokens, componentes, ícones e identidade existentes. Não criar nova marca nem mexer nas artes da planta.

| Página | Conteúdo principal | Conteúdo secundário |
|---|---|---|
| Treino | Treino de hoje/descanso, resumo de dose, iniciar/retomar, troca elegível | Editar perfil, salvos, histórico, progresso factual |
| Atividades | Hoje, concluir rapidamente, métricas opcionais com unidade | Rotinas, filtros, agenda e histórico |
| Alimentação | Diário do dia, registrar/refeições, totais conhecidos | Sugestões, plano importado, metas opcionais, histórico |

- Remover do fluxo principal escolhas cosméticas obrigatórias e cartões repetidos sem ação útil.
- Remover macros de fallback, porcentagens sem denominador válido, mensagens falsas de distância e recordes incompatíveis; não apenas renomeá-los para parecerem corretos.
- Revisar frases de “treino desbalanceado” e jornada de abdômen: contagem de músculos não é diagnóstico nem prova de desequilíbrio físico; planta da jornada não deve prometer progresso real de MyPlant. Manter apenas informação útil e factual.
- Após a configuração inicial, iniciar treino deve exigir no máximo a ação de iniciar e a preparação já prevista; registrar alimento recente deve permitir escolher, ajustar porção e confirmar sem novo wizard.
- Formulários com labels, ajuda associada ao campo, foco visível, teclado e erros recuperáveis. Sheets/dialogs prendem e restauram foco; botão voltar respeita contexto.
- Controles de toque confortáveis, contraste e estado não dependente só de cor, leitura em zoom, `prefers-reduced-motion`, safe areas e teclado virtual. Evitar narrar cada segundo do timer ao leitor de tela.
- Estados explícitos de loading/erro/vazio/sem opções elegíveis; esqueletos não podem ficar presos. Botões não disparam duas vezes enquanto a mesma operação está pendente, mantendo retries possíveis após erro.
- Validar largura de 360, 390 e 768px, além de desktop 1280px. Nenhum scroll horizontal ou CTA escondido sob navegação/teclado. Testar ambos os temas se suportados.
- Evitar novas dependências para funções simples. Não pré-carregar grandes catálogos/históricos na Home; carregar detalhes sob demanda e evitar buscas por nome item a item em um plano já resolvido por IDs.

Aceite: as três jornadas são mais curtas e compreensíveis sem perda de dados, sem mock de sucesso e sem regressão de navegação.

## 12. Etapa 8 — Matriz obrigatória de regressão

Use os testes existentes como base. Escreva testes novos para defeitos e fronteiras reais, não snapshots gigantes ou testes que apenas repetem uma fórmula da implementação. Dados e relógio devem ser determinísticos. Testes concorrentes precisam executar no banco de teste; mocks não demonstram unicidade/atomicidade.

| ID | Cenário | Critério |
|---|---|---|
| Q01 | Boot e imports assíncronos | Test runner encerra sem erro não tratado; cold start e timeout preservados. |
| Q02 | Usuário A usa log/receita/atividade/treino de B | Acesso negado, sem modificação nem vazamento. |
| Q03 | PATCH de `routine_bonus_xp` em ambos aliases | Campo rejeitado/protegido; prêmio não muda. |
| Q04 | Batch alimentar com um alimento inválido | Zero inserções e estado de pular intacto. |
| Q05 | Batch repetido/concorrente com mesma chave | Um conjunto de logs; mesmo resultado. |
| Q06 | Mesma chave, payload diferente | 409 e dados originais preservados. |
| Q07 | Receita/repetir perde resposta após commit | Retry não duplica ingredientes nem ação diária. |
| Q08 | Importação dos exemplos de quantidade | Porções/texto preservados; pendências explícitas. |
| Q09 | Dois lanches e refeição com mais de três itens importados | Nenhum bloco/item perdido. |
| Q10 | Alimento desconhecido e busca ambígua | Sem associação ao primeiro resultado e sem macros inventados. |
| Q11 | Preview 150 g com base 100 g, depois salvar e editar para 200 g | Escalas 1,5 e 2; preview e banco coerentes. |
| Q12 | Catálogo muda após registro | Histórico mantém sua base; edição de porção não muda alimento silenciosamente. |
| Q13 | Vegano/vegetariano/restrição em pin, receita, troca e fallback | Todos os ramos respeitam política; vazio quando necessário. |
| Q14 | Menor de idade, dados ausentes, modo sem metas, limite conflitante | Sem estimativa inadequada; diário utilizável. |
| Q15 | Meta manual + edição de horário/preferência | Meta permanece manual e inalterada. |
| Q16 | Dois patches independentes de perfil concorrentes | Ambos os campos preservados; null e ausente distintos. |
| Q17 | Excluir A falha depois de registrar B | B permanece; estado final reconciliado. |
| Q18 | Virada do dia e retorno de aba | Hoje muda em São Paulo; seleção histórica permanece; resposta antiga não contamina. |
| Q19 | Editar somente nome de agenda com vários horários/data única | Todos os outros campos preservados. |
| Q20 | Concluir valor `1,5` e recarregar | 1.5 com unidade correta em todas as camadas. |
| Q21 | Leitura: três valores de 20 páginas | Nenhum quilômetro ou caminhada inventado. |
| Q22 | Distância m/km, ciclismo e log legado sem unidade | Conversão correta; rótulo preciso; ambíguo excluído da métrica. |
| Q23 | Atividade recém-criada/semanal/flexível | Denominador honesto, sem penalizar dias não previstos. |
| Q24 | Vários lembretes do hábito avulso; mesma Activity em duas rotinas | Hoje não duplica tarefa por horário; rotinas continuam independentes; economia preservada. |
| Q25 | Deep link antes do carregamento terminar | Editor abre após carga; erro é recuperável. |
| Q26 | Rotina perde resposta no último item e retoma | Sem duplicar conclusão, bônus ou celebração. |
| Q27 | minimum→full, retries e concorrência no limite diário | Preserva upgrade e teto existentes. |
| Q28 | Dias fracionários e descanso inválido | 400, sem NaN/null persistido indevidamente. |
| Q29 | Restrição física + pin/troca incompatível | Filtro forte; fallback não viola restrição. |
| Q30 | Pins acima da capacidade | Volume limitado e pins excedentes preservados. |
| Q31 | Frequências 2, 5 e 7; histórico acima de 12 entradas | Janela recente não limita progresso; repetição no mesmo dia não acelera. |
| Q32 | Feedback ausente, difícil, dor e proposta aceita duas vezes | Dose conservada/bloqueada conforme regra; ajuste único. |
| Q33 | Descanso por item 45s e global 30s | 45s, exceto override explícito. |
| Q34 | Refetch após edição do treino | Draft e seleção intencional permanecem. |
| Q35 | Player suspenso, recarregado e retomado | Sem conclusão automática; tempo e fase coerentes. |
| Q36 | Mesmo exercício, 30 reps anteriores e 45s atuais | Nenhum recorde entre unidades. |
| Q37 | Exercício desconhecido ou medida inválida no `/complete` | Rejeitado sem histórico, active-day ou prêmio. |
| Q38 | Falha entre histórico/ciclo/prêmio + retry | Todos os efeitos corretos exatamente uma vez. |
| Q39 | Falha parcial às 23:59, retry às 00:01 SP | Dia original preservado; prêmio do novo dia livre. |
| Q40 | Duas sessões distintas concorrentes no dia | Dois históricos legítimos, um prêmio de primeiro treino. |
| Q41 | Navegação autenticada nas três páginas | Operações verificadas após reload; sem erro de console associado. |
| Q42 | Mobile, teclado, foco e movimento reduzido | Conteúdo legível, ações acessíveis e nenhuma sobreposição impeditiva. |

Fixtures não precisam ter esses nomes nos testes; o checkpoint deve apontar quais testes/evidências cobrem cada grupo. Falhas devem ser reproduzidas antes ou demonstradas por teste que falharia contra o comportamento antigo.

### Verificação de banco e migrações

- Aplicar migrações novas em banco de teste com o esquema esperado. Testar caminho de atualização a partir de registros legados, além de instalação limpa quando viável.
- Constraints/índices devem cobrir ownership, unicidade e consultas realmente usadas. Transações precisam funcionar com múltiplas instâncias do servidor.
- Funções com privilégios elevados usam schema/search_path explícito e grants mínimos; endpoints nunca repassam `user_id` do body como identidade.
- Não considerar mocks de repositório suficientes para provar comportamento de uma RPC. Se banco não estiver disponível, deixar esse gate claramente pendente.
- Descrever ordem de rollout compatível e procedimento de reversão de aplicação. Não escrever rollback destrutivo que apaga dados novos; preferir migração corretiva quando necessário.

## 13. Etapa 9 — Gates finais e entrega

Execute no ambiente adequado:

```bash
npm run lint
npm test
npm run build
```

Execute também os testes de integração adicionados e scripts específicos já exigidos pelo repositório. `npm test` inclui validação das mídias na base. Se houver mudança de comportamento nativo/Capacitor, executar `npm run cap:sync` e validar lifecycle em ambiente nativo disponível; sync sozinho não comprova funcionamento em aparelho. Se alterar áudio/assets, execute a verificação correspondente existente.

No navegador autenticado de teste, faça uma jornada completa por área e reabra os dados depois de reload:

1. Configurar/revisar treino → gerar → trocar item → iniciar → pausar/retomar → concluir → verificar histórico/prêmio.
2. Criar atividade com agenda → editar nome → concluir com unidade → executar/retomar rotina → verificar Hoje e histórico.
3. Usar Alimentação sem metas e com meta manual → importar/revisar porções → registrar → editar/excluir/desfazer → repetir refeição → verificar totais e restrições.

Use conta e dados de teste; não criar refeições/treinos falsos na conta pessoal de produção. Documente capturas das páginas modificadas quando o ambiente permitir, sem dados sensíveis.

Atualize `docs/internal/DEVLOG.md` e documentação de contratos/regras alteradas. Revise o diff final para arquivos não relacionados, secrets, migrations antigas modificadas, dependências desnecessárias e comportamento econômico alterado.

Resposta final obrigatória, curta e objetiva:

- Mudanças concluídas por área e problemas resolvidos.
- Migrações novas e ordem de aplicação, sem alegar aplicação em produção.
- Comandos realmente executados e resultados.
- Evidência de jornada autenticada e testes de concorrência/banco, ou bloqueio exato de cada item não executado.
- Riscos/limitações remanescentes e arquivos/diff/PR quando disponíveis.

Não declarar “100% funcional”, “sem bugs” ou “sem retrabalho” apenas porque build passou. Não marcar item concluído por existir código sem verificação do comportamento. Não parar após a primeira página: concluir as três áreas e os contratos compartilhados deste escopo, salvo bloqueio externo explicitamente registrado.

## 14. Referências e como aplicá-las

Fontes consultadas em 22/09/2026. São fundamentos de produto e limites de interpretação; as regras técnicas e heurísticas de progressão deste prompt são decisões propostas, não prescrições validadas por essas entidades. Para nova alegação de saúde, consulte fonte primária; não use blogs de SEO como prova.

- [ACSM — atualização de treinamento resistido de 2026](https://acsm.org/resistance-training-guidelines-update-2026/): consistência, individualização e simplicidade importam. Não vender complexidade, treino até a falha ou dificuldade crescente como necessários para todo usuário.
- [OMS — Physical activity](https://www.who.int/news-room/fact-sheets/detail/physical-activity): diferenciar atividade física, fortalecimento e outros hábitos. O catálogo de abdômen não cobre sozinho todas as recomendações gerais.
- [CDC — intensidade de atividade física](https://www.cdc.gov/physical-activity-basics/measuring/index.html): uma explicação opcional de esforço pode usar sinais compreensíveis; não deduzir intensidade por um número genérico.
- [Ministério da Saúde — Guias alimentares](https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/guias-alimentares): considerar comida, rotina e contexto; não reduzir qualidade alimentar a calorias restantes.
- [USDA FoodData Central](https://fdc.nal.usda.gov/) e [API Guide](https://fdc.nal.usda.gov/api-guide/): preservar origem, identificação e unidades dos dados. Reusar catálogo auditável; não exigir nova API online para registrar. Não inventar IDs nem assumir licença de outras tabelas por serem acessíveis publicamente.
- [NIDDK — Body Weight Planner](https://www.niddk.nih.gov/health-information/weight-management/body-weight-planner): referência de ferramenta que delimita elegibilidade adulta e exclui gravidez/amamentação. O Evolyn deve deixar claros os limites do seu estimador de bem-estar.
- [Mifflin et al. — equação original](https://pubmed.ncbi.nlm.nih.gov/2305711/): gasto de repouso estimado não é gasto total medido, e multiplicadores adicionam hipóteses.
- [Supabase — Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security): `service_role` exige atenção à autorização no servidor; não confiar em políticas de uma identidade de autenticação que o app não usa.

Agora execute a etapa 0 e prossiga até a entrega. Use os checkpoints para continuar com precisão, sem trocar implementação por um novo relatório genérico.
