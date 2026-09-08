# Mídia de exercícios no runtime

A fonte de verdade é `shared/exercise-media.json`. Não adicione arquivos ou paths diretamente nesta pasta sem atualizar o manifest.

- `ready`: mídia Evolyn revisada, com origem e licença registradas;
- `legacy`: arquivo anterior ainda exibido, mas sem proveniência comprovada;
- `needs_review`: arquivo anterior com problema técnico adicional;
- `missing`: especificação pronta, arquivo ainda não produzido e fallback obrigatório.

Execute `npm run media:validate` antes de enviar uma alteração. O guia completo de produção e revisão fica em `docs/internal/EXERCISE_MEDIA.md`.
