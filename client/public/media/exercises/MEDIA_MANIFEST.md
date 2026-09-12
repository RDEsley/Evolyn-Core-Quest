# Mídia de exercícios no runtime

A fonte de verdade é `shared/exercise-media.json`. Não adicione arquivos ou paths diretamente nesta pasta sem atualizar o manifest.

- `ready`: demonstração revisada e renderizável;
- `gif`: arquivo fornecido/autorizado pelo mantenedor, otimizado e nomeado pelo slug;
- `png` / `svg` / `webp`: holds estáticos (arquivo real); sem Pausar/Reiniciar;
- `procedural`: não possui arquivo binário; o SVG é montado no cliente pelo slug (só dinâmicos).

Execute `npm run media:validate` antes de enviar uma alteração. O guia completo de produção e revisão fica em `docs/internal/EXERCISE_MEDIA.md`.
