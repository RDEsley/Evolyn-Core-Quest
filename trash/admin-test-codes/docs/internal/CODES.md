# Códigos internos de QA

Não existe resgate público de códigos. A seção **Códigos de teste** aparece somente para `role = admin`, e o servidor revalida a função no endpoint `POST /api/admin/test-code`.

## Códigos de teste (QA)

Ferramentas internas de QA para a própria conta com `role = admin`. Não são códigos-presente, não listam na UI e não aceitam usuário-alvo no cliente.

| Código | Acesso | Efeito | Persistente? | Repetível? | O que altera | Como desfazer/resetar |
| --- | --- | --- | --- | --- | --- | --- |
| `levelup` | admin_only | Leva exatamente ao próximo nível e usa o Level Up real | Sim | Sim, até 250 | XP lifetime mínimo do próximo nível | Não reduz XP; use apenas em conta QA |
| `streak` | admin_only | Soma 1 ao streak e usa a celebração real | Sim | Sim | `streak_atual` e `streak_maior` quando necessário | Ajuste administrativo manual se necessário |
| `frozen` | admin_only | Reproduz a celebração real de Frozen | Não | Sim | Apenas fila visual local | Fecha sozinho; `reset` limpa previews QA pendentes |
| `reset` | admin_only | Volta a própria conta ao começo do dia atual | Sim, só no dia | Sim | XP/meta, presente, Activities, Rotinas derivadas, treino, ActiveDay, missão diária e Nutrição de hoje | Não restaura registros removidos de hoje |
| `evolucao` | admin_only | Reabre coleta individual e coletiva do Caminho | Não na economia | Sim | Preview QA separado | Execute novamente ou `reset` |
| `meta` | admin_only | Coloca Activity XP em 100 e libera o Presente Diário | Sim no dia | Sim | Meta e claim diário não coletado | `reset` |
| `missao` | admin_only | Deixa uma missão diária concluída e não coletada | Não na economia | Sim | Preview QA separado | Colete a missão ou use `reset` |
| `folhas` | admin_only | Soma 100 Folhas e usa o feedback real | Sim | Sim | Saldo real de Folhas | Ajuste administrativo manual se necessário |
| `dourada` | admin_only | Soma 1 Folha dourada e usa o feedback real | Sim | Sim | Saldo real premium | Ajuste administrativo manual se necessário |

## Segurança e idempotência

- `POST /api/admin/test-code` exige JWT e revalida `role = admin` no servidor e na RPC.
- Cada resgate de QA pode enviar `execution_id` UUID. Retry do mesmo UUID devolve o recibo anterior sem reaplicar; novo clique cria nova execução.
- RPCs e tabelas QA são exclusivas de `service_role`; `public`, `anon` e `authenticated` estão revogados.
- Ações diárias usam `America/Sao_Paulo`.

## Semântica do reset

`reset` apaga somente registros da data atual da própria conta admin: Activities (incluindo progresso de Rotinas derivado), ActiveDay, Presente, reward/registro de treino, logs/claim diário da Nutrição e assignment/claim de missão diária. Também zera os contadores diários do perfil.

Ele preserva XP lifetime/nível, Folhas, Folhas douradas, inventário, cosméticos, preferências, Google Calendar, push, lembretes, streak acumulado, dias anteriores e missões semanais/mensais.

## Preview de evolução

`evolucao` usa `admin_test_state`, separado de `level_reward_claims`. A tela calcula os rewards reais e permite claim individual ou `Coletar todas`, mas não grava no ledger nem concede economia/cosméticos. A mesma estratégia é usada em `missao`: a coleta reproduz feedback e XP flight sem creditar XP permanente.
