# MyPlant — jardim e coleção

MyPlant mantém árvores persistentes com crescimento por cuidado, idade ativa, produção de Folhas e personalização. O catálogo tem sete espécies e 22 novos cosméticos; os visuais existentes permanecem válidos.

## Fontes de verdade

- `shared/myplant-catalog.ts`: IDs, descrições, previews, pesos e preços de referência.
- `plant_collection_catalog`, `plant_species`: preços e produção efetivos no servidor.
- `plant_species_reward_tracks`: 30 dias de rewards por espécie/versão. Broto existente mantém track 1; novas aquisições usam track 2.
- `20261005173736_myplant_species_collection.sql`: transações, backfill e permissões. Migrations antigas permanecem imutáveis.
- `plant_collection_config.enabled`: false até API e cliente compatíveis estarem publicados e validados. Detalhes operacionais no relatório desta entrega.

## Espécies

| Espécie | Raridade | Folhas/dia | Preço em Folhas |
| --- | --- | ---: | ---: |
| Broto Evolyn | Comum | 100 | Inicial |
| Carvalho | Rara | 140 | 1.800 |
| Cerejeira | Épica | 200 | 4.500 |
| Pinheiro Glacial | Lendária | 260 | 10.000 |
| Jacarandá | Mítica | 330 | 22.000 |
| Árvore Aurora | Secreta | 400 | 45.000 |
| Árvore Meia-noite | Épica | 200 | 4.500 |

Uma instância por espécie e usuário. Apenas uma equipada. A aquisição chega guardada, com cuidado/idade zero. Não há replantio para repetir recompensas. A espécie define produção; cosméticos não alteram taxa.

## Cuidado, idade e troca

- Hold completo registra o copo configurado; soltar antes cancela. Rega é validada e idempotente no servidor.
- Primeira rega do dia de São Paulo fixa árvore e meta em `plant_account_care_days`.
- Aos 80%, conclui cuidado e incrementa `growth_day` uma vez, limitado a 30.
- Antes da primeira rega, troca livre. Depois, troca bloqueada até 80%; água restante continua vinculada à árvore cuidada hoje, mesmo após trocar.
- Meta alterada depois da primeira rega vale no dia seguinte.
- Árvores adultas continuam sendo cuidadas sem dia 31.
- Idade é tempo equipado, incluindo offline: `active_seconds_total` + intervalo de `active_since`. Guardadas pausam idade e produção, mantendo todo progresso.
- Antes da troca, materializa renda da anterior; a nova reinicia o checkpoint, sem renda retroativa do período guardado.
- Rega/boost/colheita enviam árvore + revisão. Seleção obsoleta é rejeitada; retry retorna recibo anterior antes de conferir revisão.
- Copos, hidratação, lembretes, Boost e quotas permanecem globais da conta.

## Renda e rewards

Produção lazy pelo relógio do servidor, 100–400 unidades/dia; capacidade do chão 100. Cada unidade tem ID persistido e tom comum/dourado (chance dourada atual: 1%). O rastelo concede uma unidade da moeda correspondente. Boost mantém os multiplicadores e quotas existentes.

Cada árvore tem uma jornada própria de 30 dias de cuidado. Rewards são resolvidos pela track persistida; claim único por planta/dia. Marcos 10/20/30 colocam presente no jardim, sem crédito adicional ao resgatar o marco. Conteúdo é concedido ao abrir.

Bônus de coleção é independente do pool principal e do pity de XP:

| Fonte | Chance do bônus |
| --- | ---: |
| Diário / Alimentação / baú normal de nível | 10% |
| Mega Plant de nível | 35%, uma vez por baú |
| MyPlant dias 10 e 20 | 20% |
| Primeiro cuidado concluído do dia | 10% |
| MyPlant dia 30 | Espécie não possuída/reservada; sem elegível, 1.000 Folhas |

Os valores efetivos vêm de `plant_collection_config` e são exibidos pela API. Sorteio escolhe raridade elegível, categoria elegível e item uniforme, renormalizando pesos; não existe chance client-side nem anúncios simulados.

Posse e reservas excluem itens dos novos sorteios. O presente salva item/preço/compensação na criação. Compra antes da abertura converte o item em 25% do preço salvo, sem novo sorteio. Coleção completa sorteia compensação do catálogo. Recibos e gifts antigos não são rerollados.

## Presentes no chão e Inventário

Seis slots aleatórios persistidos por árvore. Presentes excedentes continuam no Inventário; ao liberar espaço, o mais antigo sem slot ocupa a vaga (desempate por ID). Presentes de árvores guardadas podem ser abertos pelo Inventário ou jornada da árvore, sem ativá-la.

## Cena e personalização

Cena procedural Three/R3F lazy, com um Canvas. Espécie altera copa, estrutura e cores naturais; casca, terreno, cor das folhas e tema são quatro slots globais independentes. Previews da coleção são SVG estático, sem novos contextos WebGL ou downloads de texturas.

Halloween tem abóboras, Inverno neve e outros temas detalhes estáticos. Céu/vida decorativa continuam acompanhando São Paulo: manhã 05:00–10:59, dia 11:00–16:59, entardecer 17:00–18:59 e noite 19:00–04:59. Vagalumes somente à noite; borboleta coletável segue o servidor.

Movimento pausa com documento oculto, fora do viewport ou ancestral inert e respeita movimento reduzido. Rewards prontos animam somente o círculo. Perda de WebGL mostra fallback; captura para compartilhar não cria segundo Canvas. Áudios/imagens/Lottie existentes preservados.

## API e segurança

Rotas autenticadas `/api/plant`:

- `GET /home|collection|catalog|settings`
- `GET /:id/journey`
- `POST /species/:key/purchase` e `/cosmetics/:key/purchase`
- `POST /:id/activate`
- `POST /water|passive/claim|passive/harvest|reward/claim`
- `POST /gifts/:id/claim` e `/boost/:action`
- `PATCH /:id/name` e `/settings`

Tabelas/RPCs novas são service-only, RLS sem políticas permissivas e sem grants anon/authenticated. Preço, quantidade, ownership, revisão, RNG e saldo são resolvidos no backend/banco. Operações econômicas têm lock do perfil e recibos persistidos; nenhuma secret no cliente.

## Validação

Testes SQL via PostgreSQL local/PGlite usam as funções reais de economia e pity e verificam rollback/idempotência. Não cobrem concorrência entre conexões reais. Navegador local usa componentes reais com dados sintéticos; não equivale a teste em Android/iOS físico. Gates e rollout estão em `MYPLANT_COLLECTION_DELIVERY_2026-10-05.md`.
