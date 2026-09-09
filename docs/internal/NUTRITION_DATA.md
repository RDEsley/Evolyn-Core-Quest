# Dados de Alimentação

## Estado atual

O catálogo global é a coleção curada `evolyn_br_curated`, versionada pelas migrations de Nutrition 2.0. Os valores são armazenados por porção e as receitas calculam macros a partir dos alimentos existentes; receitas não mantêm totais hardcoded.

`foods.verified` significa que o item foi revisado para uso no catálogo global. Não significa certificação clínica nem autoriza atribuir o registro a uma base externa específica.

## Proveniência e importação

- Não copiar tabelas, APIs ou planilhas externas sem registrar licença, versão, URL, unidade original e identificador de cada alimento.
- O importador futuro deve normalizar valores por 100 g, converter para a porção do Evolyn, deduplicar por `name_fold` e preservar a referência por item.
- TBCA/TACO são referências brasileiras relevantes, porém a TBCA informa restrições de reprodução e comercialização. Nenhuma importação em massa foi feita nesta rodada sem autorização/licença comercial explícita.
- Valores informados pelo usuário permanecem privados e usam `source=user` e `verified=false`.

Fontes avaliadas em 2026-09-08:

- TBCA/USP, versão 7.3: https://www.tbca.net.br/
- TACO/NEPA-Unicamp, 4ª edição: https://nepa.unicamp.br/wp-content/uploads/sites/27/2023/10/taco_4_edicao_ampliada_e_revisada.pdf

Antes de ampliar o catálogo com dados externos, confirmar por escrito a compatibilidade da licença com o modelo de distribuição do Evolyn.
