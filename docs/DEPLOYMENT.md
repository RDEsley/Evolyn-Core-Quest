# CI/CD do Evolyn

## Integração contínua

Pull requests e pushes em `main` executam o workflow **CI** com Node.js 22. A ordem dos gates é:

1. `npm run lint`
2. `npm run test`
3. `npm run build`

O merge só deve ocorrer com o job `Quality gates` aprovado.

## Entrega contínua

O repositório usa a integração Git da Vercel:

- branches e pull requests geram Preview Deployments;
- `main` gera o deployment de produção;
- o build de produção executa `npm run build:vercel` conforme `vercel.json`;
- os lembretes por Web Push rodam em `api/reminders.mjs`, agendados em `schedules` no `vercel.json`.

O banco fica no Neon, ligado ao projeto pela integração da Vercel (`NEON_DATABASE_URL`). Toda migration
deve ser criada em `db/migrations/`, validada em um Postgres local e aplicada com `npm run db:migrate`
antes do merge. Não altere manualmente o schema de produção sem registrar a migration correspondente.

## Estratégia de branches

O projeto segue GitHub Flow:

- `main` é estável e protegida;
- trabalho novo usa branches curtas como `feat/...`, `fix/...`, `docs/...` ou `chore/...`;
- toda branch volta por pull request, com CI aprovado;
- não se usa force-push em `main`;
- releases relevantes recebem tag SemVer anotada somente após validação.

## Segredos

Credenciais ficam apenas nos ambientes da Vercel, Neon ou GitHub Actions. Nunca versionar
`.env`, `.vercel/`, connection strings do banco, JWT secrets ou tokens de deploy.
