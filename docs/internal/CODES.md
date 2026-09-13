# Códigos de teste

Ferramentas internas de QA disponíveis somente para a própria conta autenticada com `role = admin`. Não são códigos-presente, não aparecem para usuário ou moderador e não aceitam usuário-alvo enviado pelo cliente.

| Código | Somente ADM | Efeito | Persistente? | Repetível? | O que altera | Como desfazer/resetar |
| --- | --- | --- | --- | --- | --- | --- |
| `levelup` | Sim | Leva exatamente ao próximo nível e usa o Level Up real | Sim | Sim, até 250 | XP lifetime mínimo do próximo nível | Não reduz XP; use apenas em conta QA |
| `streak` | Sim | Soma 1 ao streak e usa a celebração real | Sim | Sim | `streak_atual` e `streak_maior` quando necessário | Ajuste administrativo manual se necessário |
| `frozen` | Sim | Reproduz a celebração real de Frozen | Não | Sim | Apenas fila visual local | Fecha sozinho; `reset` limpa previews QA pendentes |
| `reset` | Sim | Volta a própria conta ao começo do dia atual | Sim, só no dia | Sim | XP/meta, presente, Activities, Rotinas derivadas, treino, ActiveDay, missão diária e Nutrição de hoje | Não restaura registros removidos de hoje |
| `evolucao` | Sim | Reabre coleta individual e coletiva do Caminho | Não na economia | Sim | Preview QA separado | Execute novamente ou `reset` |
| `meta` | Sim | Coloca Activity XP em 250 e libera o Presente Diário | Sim no dia | Sim | Meta e claim diário não coletado | `reset` |
| `missao` | Sim | Deixa uma missão diária concluída e não coletada | Não na economia | Sim | Preview QA separado | Colete a missão ou use `reset` |
| `folhas` | Sim | Soma 100 Folhas e usa o feedback real | Sim | Sim | Saldo real de Folhas | Ajuste administrativo manual se necessário |
| `dourada` | Sim | Soma 1 Folha dourada e usa o feedback real | Sim | Sim | Saldo real premium | Ajuste administrativo manual se necessário |

## Segurança e idempotência

- O endpoint exige JWT do Evolyn e revalida `role = admin` no servidor e na RPC; moderador recebe `403`.
- Cada clique cria um `execution_id` UUID. Retry do mesmo UUID devolve o recibo anterior sem reaplicar; novo clique cria nova execução.
- RPCs e tabelas são exclusivas de `service_role`; `public`, `anon` e `authenticated` estão revogados.
- Ações diárias usam `America/Sao_Paulo`.

## Semântica do reset

`reset` apaga somente registros da data atual da própria conta admin: Activities (incluindo progresso de Rotinas derivado), ActiveDay, Presente, reward/registro de treino, logs/claim diário da Nutrição e assignment/claim de missão diária. Também zera os contadores diários do perfil.

Ele preserva XP lifetime/nível, Folhas, Folhas douradas, inventário, cosméticos, preferências, Google Calendar, push, lembretes, streak acumulado, dias anteriores e missões semanais/mensais.

## Preview de evolução

`evolucao` usa `admin_test_state`, separado de `level_reward_claims`. A tela calcula os rewards reais e permite claim individual ou `Coletar todas`, mas não grava no ledger nem concede economia/cosméticos. A mesma estratégia é usada em `missao`: a coleta reproduz feedback e XP flight sem creditar XP permanente.
