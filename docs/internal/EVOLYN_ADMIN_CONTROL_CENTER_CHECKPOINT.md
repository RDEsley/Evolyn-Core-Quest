# Evolyn Admin Control Center — Checkpoint

> HISTORICO: snapshot da rodada indicada, nao fonte de regras vigentes de economia. Consulte a secao Fonte atual da economia em `NOTES.md` antes de implementar XP, Pontos da Meta ou Presente Diario.

## Baseline

- Branch: `main`
- HEAD inicial: `964ee954029936c3aea144a34f4620e28cf057be`
- Árvore de trabalho: limpa no início.
- Sem migration de Admin na linha desta entrega até a auditoria.

## Auditoria concluída

- `AdminPage` monta Avaliações, Usuários, Denúncias e Inbox; busca Overview, até 200 usuários, denúncias e Inbox ao mesmo tempo e bloqueia o shell com um único `PageLoader`.
- `GET /admin/overview` carrega avaliações sem limite, sugestões, até 500 perfis para estimar total, 100 mensagens e contagens. O total de usuários fica truncado e avaliações chegam completas sem necessidade.
- Busca de usuários acontece no cliente após baixar até 200 perfis. A busca de servidor existente só considera nome.
- Support já é a Inbox canônica de bug/sugestão/feedback; `app_suggestions` é uma tabela legada com dual-write, sem status. Nenhum dado legado será tratado como pendência sem status confiável.
- Reports, support e ratings já têm alguns limites de repository, mas não têm contrato de paginação exposto à UI. Busca de nomes de reports faz leituras individuais; alguns erros de repository viram listas/contagens vazias.
- Endpoints carregam o ator do banco no servidor. Operações gerais de conta, reports, Inbox, Overview e códigos QA exigem `admin`; ban/unban aceitam `admin` e `moderador`. O `unban` não aplica a mesma regra de alvo que `ban`.
- `PATCH /admin/users/:id` seleciona senha para edição, mas sua resposta usa uma projeção allowlist que omite hash. Validação ignora alguns valores inválidos e não rejeita campos desconhecidos.
- Exclusão tem dupla confirmação na UI e proteções server-side contra self-delete e exclusão de admin. O avatar é apagado antes da conta; `User.deleteById` atualmente não propaga erro do Supabase.
- Códigos QA já são exclusivos de admin, limitados por rate limit e idempotentes por `execution_id`; `reset`, `streak`, `levelup` e códigos de carteira têm efeitos persistentes descritos em `docs/internal/CODES.md`.
- MyPlant já inclui `MyPlantTreeLab` dentro da experiência da planta; Admin não deve carregar o renderer 3D.
- Não foi encontrado um audit log central. Não será criado nesta rodada sem escrita transacional entre ação e auditoria.
- A coleta de feedback já envia rota, release, build e plataforma; o servidor atualmente aceita metadata arbitrária. A UI não a exibe.

## Etapas

| Etapa | Escopo | Estado | Validação |
| --- | --- | --- | --- |
| 0 | Confirmar branch/HEAD e auditar Admin, APIs, repositories, auth e QA | Completa | Linha de base e achados acima; nenhum arquivo de runtime alterado |
| 1 | Limites, paginação, contagens exatas, metadata allowlist e segurança de endpoints | Completa | 15 testes focados de servidor verdes; contratos e allowlist cobertos |
| 2 | Control Center com Overview leve e abas independentes sob demanda | Completa | Testes da página confirmam Overview inicial, carregamento sob demanda e isolamento de erro/retry |
| 3 | Users inspector, moderação, Inbox, ratings, QA Lab e acessibilidade | Completa | UI dividida em módulos; QA reutiliza endpoint e efeitos existentes; nenhuma ferramenta QA executada |
| 4 | Testes/gates, revisão final, commit e push direto para `main` | Completa | Lint, testes, build, `cap:sync`, encoding e diff check aprovados; commit `1d824744` enviado; status Vercel `success` |

## Decisões e limites

- Admin continua admin-only na UI. O servidor permanece autoridade e conserva a permissão de moderação limitada para moderadores nos endpoints de punição.
- Paginação será por página/offset estável com tamanho pequeno e `hasMore`; não há necessidade de instalar React Query ou outra dependência.
- Overview usará apenas contagens corretas e recentes; listas aparecem somente na aba ativa e não serão carregadas em massa.
- Ratings poderão calcular distribuição com contagens `head/exact`; texto e comentários são paginados.
- Metadata de suporte será allowlist técnica pequena e sem query string, user agent bruto, tokens, conteúdo de formulários ou localização.
- Nenhum código QA será executado durante desenvolvimento. A UI explicará efeitos e dará confirmação extra ao `reset`.
- QA visual depende de navegador autenticado; se indisponível, registrar exatamente os fluxos sem evidência.
- Mudanças de schema não estão planejadas; se uma necessidade real aparecer, será registrada antes de criar migration.

## Validação e entrega

### Implementação

- Overview inicial limitado a contagens exatas e distribuição de avaliações; abas e seus bundles/carregamentos ficam sob demanda e mantêm estado após primeira visita.
- Usuários, denúncias, Inbox e avaliações usam páginas limitadas no servidor. Busca de usuário é feita no servidor por nome/e-mail/tag; métricas não transferem coleções completas.
- Validação de payloads rejeita campos inesperados e valores fora dos limites. Ban e unban compartilham as mesmas regras de alvo para staff. Exclusão propaga erro do banco antes de tentar limpeza best-effort do avatar.
- Metadata da Inbox permite somente rota sem query/fragmento, versão/build, plataforma/runtime, viewport, preferência de movimento e status de rede; listagem e resposta de alteração aplicam a mesma allowlist.
- QA Lab descreve efeitos persistentes, exige frase para reset, preserva `execution_id` entre retry e reusa os efeitos visuais/atualizações existentes. Nenhum código foi executado nesta entrega.
- Nenhuma migration foi criada e nenhum dado do banco foi alterado.

### QA visual pendente

- O runtime do navegador integrado informou lista vazia de navegadores. A verificação HTTP local em `localhost:9222/json/version` expirou. Não há sessão QA autenticada disponível; nenhum login foi contornado ou fabricado.
- Não há screenshots de evidência. Permanecem sem inspeção nos viewports 320×568, 360×800, 390×844, 412×915, 768×1024, 1366×768 e 1440×900: shell/Overview; Inbox (filtros, disclosure técnico e estados vazio/erro/paginação); Usuários (busca/paginação, inspetor, edição, moderação e confirmação de exclusão); Denúncias (filtros, ações e modal de moderação); Avaliações (distribuição, comentários e estados vazio/erro/paginação); QA Lab (cartões, link Tree Lab e diálogo de reset).
- Revisão visual responsiva, foco real por teclado, modal em viewport pequeno, zoom de texto e movimento reduzido continuam como follow-up. Os testes automatizados cobrem somente carregamento sob demanda e erro/retry isolado.

### Gates locais finais

- `npm run lint`: passou, 0 erros; permanecem os 5 warnings Fast Refresh conhecidos.
- `npm test`: passou; client 69 testes, server 731 testes. `media:validate`: 27 mapeados, 24 arquivos, 0 avisos/erros.
- `npm run build`: client e server passaram. `npm run cap:sync`: Android/iOS/Web sincronizados; nenhuma alteração nativa rastreada.
- `npm run check:text-encoding`: passou (896 arquivos). `git diff --check`: passou.
- Bundle: entrada principal 774,10 kB minificada / 220,29 kB gzip; último valor documentado antes desta rodada era 773,52 kB minificada (+0,58 kB, aproximadamente +0,08%). A rota Admin segue lazy (9,84 kB / 3,74 kB gzip); Inbox (6,32 kB), Users (14,34 kB), Moderação (5,16 kB), Ratings (3,22 kB) e QA (6,99 kB) são chunks sob demanda.
- Warnings do build: chunks `index` 774,10 kB e `MyPlantWorld` 946,42 kB (>500 kB), `eval` em `lottie-web` e import dinâmico inefetivo de Capacitor. São avisos independentes da aprovação visual e não foram introduzidas dependências novas.

Entrega feita diretamente em `main`, sem force-push, PR, tag ou release. O commit de implementação `1d82474485337484c9ef480beaf14156aa397430` foi enviado por fast-forward; o status Vercel desse commit concluiu com sucesso. A validação visual autenticada permanece pendente conforme registrado acima.
