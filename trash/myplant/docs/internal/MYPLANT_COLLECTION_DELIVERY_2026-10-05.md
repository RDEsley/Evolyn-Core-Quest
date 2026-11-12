# Coleção MyPlant — entrega de 05/10/2026

## Implementação

- Swipe de Atividade: limiar alcançável em telas pequenas, intenção horizontal explícita, cancelamento e lock por ocorrência canônica. Categorias têm superfícies legíveis; nove modelos novos incluem Treinar, sem ligação obrigatória ao Player.
- Sete espécies, 22 cosméticos, raridades/preços e temas, incluindo Halloween. Coleção com cards uniformes, filtros, confirmação de compra e previews SVG; somente o jardim usa Canvas.
- Uma espécie por conta; crescimento e idade próprios. Primeira rega fixa árvore/meta do dia; troca após 80%, água restante permanece vinculada. Idade/renda pausam enquanto guardada.
- Compra, ativação, cuidado, colheita e rewards autoritativos/idempotentes. Revisão de seleção evita aplicar ação na árvore errada; respostas de outra conta são descartadas.
- Bônus independentes dos pools existentes em Diário, Alimentação, níveis e MyPlant. Presentes salvam o sorteio na criação; duplicatas compensam pelo preço salvo. Broto existente conserva a track original.
- Seis espaços aleatórios persistidos no chão; excesso e presentes de árvores guardadas são acessíveis no Inventário e na jornada. Círculos prontos animam com pausa por visibilidade/inert e movimento reduzido.
- Áudios, imagens e Lottie originais preservados. Dependência nova apenas de desenvolvimento: PGlite 0.5.8 para executar testes PostgreSQL.

## Banco e rollout

Migration `20261005173736_myplant_species_collection.sql` aplicada por CLI vinculada a **Evolyn Core Quest**, ref `bhjpxkrqwllmtctqymhh`. Dry-run após aplicação sem pendências. Histórico anterior preservado.

Estado confirmado: catálogo 29, espécies 7, track 1 com 30 linhas e track 2 com 210; `plant_collection_config.enabled = false`.

Os 11 checks de `supabase/diagnostics/global-integrity.sql` ficaram zerados antes/depois. Checks novos de idade, progresso, espécie duplicada, posições, reservas, RLS e grants públicos também zerados. Nenhum data repair ou exclusão.

Security Advisor: apenas 75 INFO `RLS Enabled No Policy`, esperados em tabelas service-only sem grants públicos; nenhuma policy permissiva criada. [Descrição oficial do aviso](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).

Performance Advisor: seis FKs sem covering index e 22 índices ainda sem uso registrado. Dois avisos novos são `reservations.item_id` (acesso real usa PK usuário/item) e `reward_tracks.reward_day` (acesso usa PK espécie/versão/dia); tabelas referenciadas são catálogos estáticos pequenos, sem delete de runtime. Não foram criados índices apenas para silenciar INFO nem removidos índices novos/anteriores sem amostra de tráfego. [Descrição oficial](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys).

Health da aplicação publicada após a migration: `ok / connected`.

Para disponibilizar:

1. Publicar API e cliente compatíveis, acompanhar checks/deploy e validar a sessão autenticada em Web e Android.
2. Reexecutar as duas consultas de integridade, conferir preços e compras/presentes em conta QA.
3. Ativar `plant_collection_config.enabled` no projeto acima somente após essa conferência.
4. Em incidente, desativar a flag; não reverter a migration ou apagar ownership, claims, operações ou gifts. Código publicado continua necessário para exibir itens já adquiridos.

Não houve commit, push, bump, tag ou release nesta implementação. HEAD de referência permanece `7a62ba3`.

## Evidências e limites

- Suítes completas: 492 testes do cliente (115 arquivos) e 872 do servidor (112 arquivos) passaram. Os 18 testes SQL exercitam compras/retries, insuficiência de saldo, seleção obsoleta, guardadas, cuidado adulto, metas, virada diária, taxas/cap, Boost/colheita, slots/overflow, reserva/compensação, tracks, pontos e bônus dos três fluxos.
- Uma execução concorrente com build apresentou o timeout conhecido de import lazy em `AdminPage.test.tsx`. A suíte completa passou isolada com `--maxWorkers=2`; nenhum teste, timeout ou check foi desativado/relaxado.
- Lint sem erros, cinco avisos Fast Refresh anteriores. Build e sincronização Capacitor Android/iOS/Web; mídia, áudio, encoding e diff verificados.
- Navegador local com componentes reais e API sintética: 320/360 px e desktop, coleção sem Canvas/overflow, foco e scroll do modal, jornada com contraste corrigido, pine/Halloween e Cerejeira. Swipe completo conclui uma vez; curto/vertical não concluem.
- Navegador integrado indisponível; conferência via agent-browser. Isso não é validação autenticada de produção, teste de FPS ou teste em aparelho físico.
- PGlite é PostgreSQL local com transações e funções reais de economia/pity, sem concorrência de conexões de produção. Testes não demonstram estatisticamente a distribuição do RNG.
- Avisos de build existentes: eval no Lottie, chunks grandes e import Capacitor misto. Provedor/verificação de rewarded ads segue indisponível, sem integração fictícia.

Regras atuais detalhadas em `MYPLANT.md`; cautelas de manutenção em `NOTES.md`.
