# Códigos (resgate e QA)

## Resgate nas Configurações

Qualquer usuário autenticado vê **Resgatar código** (campo + botão). A política de cada código (`public` ou `admin_only`) existe somente no servidor (`server/src/data/code-registry.ts` e `server/src/services/code-redeem.ts`). Tentativa de código `admin_only` por usuário ou moderador recebe a mensagem genérica *Código inválido ou indisponível para esta conta.* — sem revelar que o código é de administrador.

Endpoint: `POST /api/codes/redeem` com corpo `{ code, execution_id? }`.

## Códigos públicos (promo)

Registro em `PUBLIC_CODE_REGISTRY` (modo, datas, recompensas). Nenhum promo ativo no momento.

| Código | Acesso | Ativo | Recompensa (quando ativo) | Observação |
| --- | --- | --- | --- | --- |
| `abdoria` | public | Não | 999 Folhas | Legado — desativado |
| `discord` | public | Não | 1000 Folhas | Legado — desativado |
| `hexa2026` | public | Não | 1 Folha dourada | Legado — desativado |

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

- `POST /api/codes/redeem` exige JWT; códigos QA revalidam `role = admin` no servidor e na RPC.
- Cada resgate de QA pode enviar `execution_id` UUID. Retry do mesmo UUID devolve o recibo anterior sem reaplicar; novo clique cria nova execução.
- RPCs e tabelas QA são exclusivas de `service_role`; `public`, `anon` e `authenticated` estão revogados.
- Ações diárias usam `America/Sao_Paulo`.

## Semântica do reset

`reset` apaga somente registros da data atual da própria conta admin: Activities (incluindo progresso de Rotinas derivado), ActiveDay, Presente, reward/registro de treino, logs/claim diário da Nutrição e assignment/claim de missão diária. Também zera os contadores diários do perfil.

Ele preserva XP lifetime/nível, Folhas, Folhas douradas, inventário, cosméticos, preferências, Google Calendar, push, lembretes, streak acumulado, dias anteriores e missões semanais/mensais.

## Preview de evolução

`evolucao` usa `admin_test_state`, separado de `level_reward_claims`. A tela calcula os rewards reais e permite claim individual ou `Coletar todas`, mas não grava no ledger nem concede economia/cosméticos. A mesma estratégia é usada em `missao`: a coleta reproduz feedback e XP flight sem creditar XP permanente.
