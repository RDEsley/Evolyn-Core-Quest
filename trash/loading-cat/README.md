# loading-cat

Carregamento antigo do app, substituído pelo Broto (`client/src/components/ui/BrotoLoader.tsx`, só CSS).

## O que está aqui

- `client/public/assets/loading_evolyn.json` e `.lottie`: a animação Lottie e seu pacote original.
- `scripts/prepare-loading-animation.ps1`: extraía o JSON do pacote `.lottie`.
- `client/src/components/ui/EvolynLoadingAnimation.tsx`, `LoadingMascot.tsx`: os players.
- `client/src/config/system-loading.ts`: a chave `SYSTEM_LOADING_STYLE` (`evolyn` | `legacy`).
- `client/src/components/ui/PageLoader.tsx` e `.test.tsx`: cópia da versão que escolhia entre Lottie e loader legado.
- Abertura sazonal antiga: `client/src/lib/boot-theme.ts`, `boot-progress.ts`, `boot-tips.ts`, `app-boot-phrases.ts`, `client/public/media/boot/*.png`, `client/src/styles/app-boot.css` e o teste do `AppBootScreen`.
- Esqueletos de carregamento: `BuilderSkeleton.tsx` (Treino) e `NutritionSkeleton.tsx` (Alimentação).

## Para voltar

Mover os arquivos de volta, restaurar o `PageLoader.tsx` desta pasta e religar `SYSTEM_LOADING_STYLE` em `App.tsx`, `AppBootScreen.tsx`, `AppBootGate.tsx`, `NutritionPage.tsx` e `TrainingPage.tsx`. Nada no banco depende deste recurso.
