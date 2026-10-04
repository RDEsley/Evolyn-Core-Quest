# Auditoria global de hardening — 2026-10-04

## Escopo e evidências

Base: `main` em `14ec2a955c21de208627a6cbcc2c223666a3b9d0`, mais recente que o SHA do prompt. Trabalho isolado das alterações locais de UI da rodada anterior. Nenhum redesign, mudança de economia, reparo de dados ou atualização de dependências.

Projeto de produção confirmado: **Evolyn Core Quest**, ref `bhjpxkrqwllmtctqymhh`. Histórico local/remoto sincronizado até `20261001222528` antes das novas migrations. Os resultados abaixo são agregados; não armazenar tokens, credenciais ou dados pessoais neste documento.

## Health e observabilidade

- Antes: probe desconectado ainda retornava HTTP 200 / `status: ok`.
- Agora: conectado retorna 200 / `ok`; desconectado ou exceção no probe retorna 503 / `degraded`. Sem erro bruto, sem cache.
- Dispatcher autenticado recebe `X-Evolyn-Dispatch-Id`; registra ID, status, duração e contadores agregados. Falhas preservam status 500/503 com categoria sanitizada, sem segredos ou payloads pessoais.
- Logs PostgREST não foram removidos e nenhum timeout/configuração Supabase foi alterado.

## PostgREST: resultado e limites

Janela móvel de aproximadamente 24 horas, entre 2026-10-03 19:59 UTC e 2026-10-04 20:00 UTC:

- 3.409 registros de log continham a mensagem Warp; 4.306 ocorrências textuais porque alguns registros concatenam mensagens.
- Forte recorrência nos segundos 00 (1.402 registros), 01 (967) e 31 (793), compatível com tarefas de minuto e encerramento de conexões. Frequência sozinha não prova a origem.
- Cron de reminders: 1.440 execuções bem-sucedidas; nenhuma falha. Retenção do cron: uma execução bem-sucedida.
- `pg_net`: 360 respostas retidas, todas HTTP 200 e `timed_out = false` (retenção de aproximadamente 6 horas).
- Logs HTTP Supabase: 21.410 respostas 200, 1.400 respostas 204, 13 respostas 201, uma 304 e 177 respostas 409. Nenhuma 5xx nessa janela; todos os 409 eram em `push_delivery_log`, cuja unicidade arbitra claims concorrentes.
- `pg_stat_statements`: função privada que agenda o HTTP do reminder com média 14,51 ms e máximo 500,76 ms em 45.969 chamadas acumuladas; RPC MyPlant observada com média próxima de 56 ms. Estatísticas acumuladas não identificam uma requisição específica.
- Migrations recentes de timeout HTTP e acknowledgement revisadas; pg_net/cron não sustentam a hipótese de falha periódica no dispatcher. As consultas periódicas de fontes de reminders tiveram respostas rápidas no período.

Existe um bug documentado no próprio PostgREST: [False Warp server error logged during normal operation, #4799](https://github.com/PostgREST/postgrest/issues/4799), corrigido no upstream pelo PR #4800. A mensagem coincide com a auditada. **Os dados são compatíveis com esse ruído de log e não mostram impacto HTTP 5xx no período; não provam que cada registro local tenha a mesma origem.**

Ainda falta ID compartilhado entre cada mensagem Warp e a requisição/conexão correspondente, confirmação da versão/build PostgREST gerenciada que contém a correção e correlação de incidentes reais com logs Vercel. Instrumentação agregada do dispatcher prepara essa correlação. Não aumentar timeout, reescrever RPC ou alterar a configuração gerenciada com esta evidência.

## Grants e RLS: classificação explícita

Inventário inicial: 68 tabelas públicas, todas com RLS. Nenhum acesso direto do browser às tabelas foi encontrado em `client/src`; o app usa a API Express com credencial de serviço no servidor.

Categorias: A = service-only; B = leitura pública deliberada; C = browser-auth deliberado; D = legado sem necessidade. Nenhuma tabela foi classificada como C ou D: nomes legados não justificam remoção de tabelas com consumidores ou recibos de compatibilidade.

14 tabelas mantinham privilégios amplos para anon/authenticated. A migration revoga privilégios das 67 tabelas de aplicação desses roles e de PUBLIC, preservando os grants do service_role. `health_ping` conserva somente SELECT para anon porque `.github/workflows/keep-supabase-alive.yml` o consulta diretamente com chave anon; DML público é removido.

| Tabela | Classe | Acesso anon/authenticated |
| --- | --- | --- |
| `active_days` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `activities` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `activity_logs` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `admin_test_code_executions` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `admin_test_state` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `app_ratings` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `app_suggestions` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `auth_rate_limits` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `daily_reward_claims` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `daily_workout_rewards` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `exercises` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `follows` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `food_favorites` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `food_logs` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `foods` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `gift_code_redemptions` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `google_calendar_connections` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `google_calendar_event_links` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `google_calendar_imports` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `google_calendar_oauth_states` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `health_ping` | B — SELECT público do keep-alive | anon: somente SELECT; authenticated: nenhum |
| `leaderboard_podium_history` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `leaderboard_week_payouts` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `level_pass_orders` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `level_reward_claims` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `notifications` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `nutrition_daily_meal_claims` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `nutrition_daily_meal_states` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `nutrition_log_batch_idempotency` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `nutrition_profiles` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `nutrition_recipe_favorites` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `nutrition_recipe_items` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `nutrition_recipes` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_boost_executions` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_boost_state` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_daily_progress` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_gift_config` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_gifts` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_growth_reward_claims` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_growth_rewards` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_passive_claim_executions` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_passive_harvest_executions` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_passive_wallet` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_pending_leaves` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_phrase_slot_prices` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_phrase_slot_purchases` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_pots` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_species` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `plant_water_logs` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `profile_likes` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `profile_views` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `profiles` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `push_delivery_log` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `push_subscriptions` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `quest_assignments` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `quest_claims` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `routine_items` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `routines` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `saved_workout_slot_purchases` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `support_messages` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `user_plant_pots` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `user_plant_settings` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `user_plants` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `user_reports` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `weight_logs` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `workout_completion_feedback` | A — API/service-only | Já sem grants anon/authenticated; restrição explícita |
| `workout_history` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `workout_presets` | A — API/service-only | Removidos grants amplos de anon/authenticated |
| `auth_token_revocations` (nova) | A — API/service-only | Nenhum; service_role tem somente SELECT/INSERT |

RLS sem policy permanece intencional. Nenhuma policy permissiva foi adicionada. A tabela nova tem RLS e índice primário no hash. Findings INFO `RLS Enabled No Policy` continuam esperados para tabelas service-only; não equivalem a permissão pública.

## Autenticação e sessão

Evolução mínima, preservando JWT custom, transporte Bearer e expiração configurável:

- Tokens novos recebem `jti` aleatório; duas sessões não compartilham token por coincidirem usuário/segundo.
- Logout verifica o JWT e grava SHA-256 do token com sua expiração. Não armazena o Bearer nem segredo.
- Cada token válido passa por um lookup da PK em `auth_token_revocations`; tokens malformados/expirados não consultam o banco.
- Revogado retorna 401; erro de leitura retorna 503, sem autenticação otimista. Logout retorna 503 se não conseguir persistir.
- Tokens anteriores, sem jti, também podem ser revogados por hash. Logout de um aparelho não revoga outro token.
- Retenção diária apaga somente revogações de JWT já expirados. Não há cache de aceitação que permita reuso após logout em outra instância.
- Rate limits de login/register/forgot-password e autorização admin preservados.

Custo: uma chamada PostgREST de leitura por request autenticado, usando igualdade na PK e no máximo uma linha. EXPLAIN ANALYZE em produção confirmou Index Only Scan na PK, 0,078 ms de execução SQL para um hash sintético ausente; isso não mede latência HTTP nem garante p95 sob carga. Não exige join ou scan de sessões. O overhead HTTP existe e deve ser acompanhado nos p95 de API; um cache positivo foi evitado porque atrasaria a revogação entre instâncias. Esta rodada não cria refresh tokens, inventário de aparelhos ou logout global.

Falhas na limpeza local de notificações não impedem a tentativa de revogação remota. Testes cliente cobrem esse caso e propagação da falha do servidor com limpeza local.

Limites: requests que já passaram pela validação podem terminar durante um logout; logout sem rede limpa o estado local, mas não consegue garantir revogação no servidor. A solução não elimina risco de XSS antes da revogação.

**BLOCKER de account recovery:** forgot-password continua indisponível (503). AbstractAPI valida email; não é um provider de entrega/reset. Não há fluxo de envio real implementado. Reset exige provider transacional configurado, token aleatório de uso único com hash/expiração, rate limit e resposta não enumerável, troca transacional e invalidação de todas as sessões do usuário. Não foi improvisado nesta rodada.

## CSP

- API JSON: CSP aplicada, `default-src 'none'; base-uri 'none'; frame-ancestors 'none'`.
- SPA: boot JS/CSS antes inline externalizados para `boot-shell.js` e `boot-shell.css`, preservando o comportamento.
- Vercel: **Content-Security-Policy-Report-Only**, sem inline script/unsafe-eval, permitindo Google Fonts, assets, workers/blob e estilos inline usados por React/Framer/Lottie.
- Não existe coletor remoto de violações nesta rodada; report-only permite inspeção no navegador e não bloqueia o app.
- Enforcement da CSP Web fica pendente de validação real de PWA, Lottie, Three, áudio/fonts e WebView Android/iOS. O navegador integrado não estava disponível; testes estáticos/build não substituem essa validação. A permissão connect-src https deve ser refinada aos hosts reais antes do enforcement.

## Rewarded ads

`rewardedAdsAvailable: false` continua a fonte de disponibilidade. O endpoint de boost rewarded retorna 503; claims da trilha são decididos no servidor e não usam `watched: true`. Não há SDK/vídeo fictício ou reward concedido pelo browser.

**Pendente: REWARDED ADS PROVIDER + SERVER VERIFICATION.** Inclui provider real, verificação autenticada de evento, replay/idempotência e vínculo entre usuário, anúncio e reward. Não liberar a trilha premium legada por boolean informado pelo client.

## Índices

Adicionado apenas `plant_pending_leaves_plant_created_idx (user_plant_id, created_at, id)`: RPCs de coleta/boost usam somente user_plant_id e ordenação temporal; o índice anterior começa por user_id e não cobre essa busca. Também cobre a FK na remoção da planta. EXPLAIN pós-migration usou Index Only Scan nesse índice sem forçar o planner (0,109 ms com UUID sintético ausente; amostra pequena, não benchmark de carga).

Não adicionados nesta rodada: plant_boost_executions.user_plant_id, plant_passive_harvest_executions.user_plant_id, plant_gifts.growth_reward_day e workout_completion_feedback.usuario_id. Predominam consultas por owner/chave da execução, tabelas pequenas e referências estáticas; não há evidência atual de custo que justifique os quatro índices adicionais. Reavaliar com volume/plano reais. Nenhum índice marcado unused foi removido.

## Integridade e validação

Checks read-only antes das migrations: **zero divergências** em duplicidade de atividade/client_completion_id, claim de crescimento, quantidade de plantas equipadas, capacidade de treinos salvos, Pontos 0..100, XP Atividades+Notas 0..500 quando reset é hoje, XP total negativo, presente diário sem payload, refeição skipped com log, endpoint push duplicado e presentes pending/claimed inconsistentes.

Checks repetidos pós-migration: os mesmos 11 contadores permaneceram zero. SQL reproduzível em `supabase/diagnostics/global-integrity.sql`, usando o campo persistido correto de XP total, `gamificacao.nivel_xp`. Nenhum dado foi reparado ou apagado.

Migrations aplicadas ao projeto confirmado, com histórico local/remoto sincronizado e dry-run final sem pendências:

- `20261004200014_global_service_only_grants.sql`
- `20261004200017_auth_token_revocations.sql`
- `20261004200419_plant_pending_leaf_lookup_index.sql`

Verificação posterior: 69 tabelas públicas, todas com RLS; somente anon SELECT em health_ping entre os grants anon/authenticated; grants de serviço anteriores preservados; serviço novo limitado a SELECT/INSERT. Inserção idempotente + leitura sob role service_role testadas em transação com rollback, sem persistir token sintético. Cron de retenção ativo às 04:23 UTC, sem alterar os jobs de reminders existentes.

Security Advisor: 68 INFO RLS Enabled No Policy esperados (67 anteriores + revogações). Performance Advisor: FKs sem índice de 5 para 4; unused indexes de 21 para 23 após os índices novos, sem remoção.

Gates locais: 380 testes cliente (102 arquivos), 841 servidor (110 arquivos), lint sem erros com 5 avisos Fast Refresh existentes, build, cap:sync Web/Android/iOS, 27 mídias validadas, encoding e git diff --check. Paths nativos gerados com junctions do worktree foram restaurados; nenhum caminho local entrou no commit. Validação visual/física de scroll e enforcement de CSP segue pendente por indisponibilidade do navegador integrado.

## Scroll ao excluir atividade

AppSurface e Modal guardavam/restauravam body overflow independentemente. Ao fechar a superfície inferior antes da confirmação, a última restauração podia reintroduzir `hidden` sem overlay aberto, travando todas as rotas.

Os overlays agora compartilham um gerenciador com proprietários; somente o último libera o overflow original. Inclui AppSurface, Modal, AuthSheet e WheelNumberPicker. Regressões cobrem ordens de fechamento, StrictMode, restauração e montagem da próxima página; não altera o layout das páginas.
