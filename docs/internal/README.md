# Documentação interna do Evolyn

Este diretório contém **memória técnica, referências de identidade e material histórico usado na manutenção do Evolyn**.

`internal` significa interno ao fluxo de desenvolvimento, **não secreto**. Tudo que estiver aqui é versionado e pode ficar visível no repositório público.

Nunca salve neste diretório:

- senhas;
- tokens;
- chaves privadas;
- credenciais do Supabase/Vercel;
- dumps com dados reais;
- dados pessoais de usuários;
- qualquer material que dependa de confidencialidade.

## Leitura para agentes

Antes de alterações relevantes, consulte:

- `docs/internal/NOTES.md` — decisões e riscos atuais;
- entradas recentes de `docs/internal/DEVLOG.md` — contexto recente útil;
- `docs/internal/REBUILD_PLAN.md` — plano da reconstrução 1.0 (lançada como 0.9.0) e o que ficou pendente dela.

O código continua sendo a fonte principal para entender a implementação atual. Auditorias e checkpoints anteriores à reconstrução saíram do repositório; estão no histórico do Git.

## Estrutura

```text
docs/internal/
├── README.md
├── NOTES.md
├── DEVLOG.md
├── REBUILD_PLAN.md
├── TRAINING_CATALOG_2.md
├── EXERCISE_MEDIA.md
├── NUTRITION_DATA.md
├── ASSET_PROVENANCE.md
└── logos-icons/
```

`NUTRITION_DATA.md` registra a origem e o tratamento do catálogo de alimentos.

`TRAINING_CATALOG_2.md` registra a curadoria do catálogo abdominal, decisões de compatibilidade, presets e o manifesto de mídia ainda necessária.

`EXERCISE_MEDIA.md` registra o inventário visual, as especificações originais Evolyn, a licença e o pipeline de validação das demonstrações.

`ASSET_PROVENANCE.md` registra o gate de origem/licença dos assets distribuídos na beta.

`../media-licensing.md` contém a auditoria individual dos áudios e as faixas bloqueadas no runtime público.

## NOTES.md

Registra somente informações que continuam úteis para manutenção, como:

- decisões arquiteturais;
- compatibilidades importantes;
- limitações e riscos conhecidos;
- regras que não são óbvias lendo o código.

Não usar como changelog, lista de commits, histórico de prompts ou arquivo de tarefas concluídas.

## DEVLOG.md

Mantém memória recente do desenvolvimento para facilitar continuidade entre sessões e agentes.

Registre apenas acontecimentos relevantes e compacte/remova entradas que perderem utilidade.

## logos-icons/

É a **fonte de verdade dos arquivos originais da identidade visual**.

- `logo-oficial/` — símbolo transparente usado em favicons e superfícies pequenas;
- `logo-completa-transparente/` — assinatura completa usada em superfícies amplas;
- `app-icon.png` — composição quadrada usada nos launchers e ícones instaláveis.

Antes de criar ou reutilizar uma logo, consulte este diretório. Ao atualizar branding, revise também os consumidores reais em:

```text
client/public/brand/
client/public/manifest.webmanifest
android/
ios/
metadata
Open Graph
favicon
splash
```

Não importe assets de `docs/internal/` diretamente no runtime. Copie ou gere as variantes apropriadas para os diretórios consumidos pela aplicação.
