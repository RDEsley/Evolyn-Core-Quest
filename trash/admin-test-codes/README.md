# admin-test-codes

Códigos de teste de QA para administradores (`levelup`, `streak`, `frozen`, `reset`, `evolucao`, `meta`, `missao`, `folhas`, `dourada`) e a aba "QA Lab" do painel.

- Cliente: `AdminQaTab`, `RedeemCodeSection`, `lib/admin-test-feedback.ts`, `lib/api/codes.ts`.
- Servidor: `services/admin-test-codes.ts`, `admin-test-state.ts`, `code-redeem.ts`, `data/code-registry.ts`, testes.
- `docs/internal/CODES.md`: documentação dos códigos.

A rota `POST /api/admin/test-code` saiu e as missões não consultam mais o estado de teste. As funções SQL `execute_admin_*` e as tabelas `admin_test_*` continuam no banco, sem uso. Códigos para todos os usuários entram na Fase 5 com tabelas próprias.
