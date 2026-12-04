/**
 * Gera os SVGs estáticos dos pets (client/public/media/pets/<id>.svg) a partir do mesmo
 * desenho usado no app. Uso (na pasta client): npx tsx scripts/render-pet-svgs.tsx
 * Os PNGs de avisos e compartilhamento saem destes arquivos (ver docs/BRANDING.md).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// O tsx compila JSX no modo clássico fora do projeto do Vite.
(globalThis as { React?: typeof React }).React = React;

const { PetArt } = await import('../src/components/ui/PetArt');
const { PET_IDS } = await import('../../shared/pets');
// Os pets pagos ficam num pedaço à parte no app: aqui o desenho completo é carregado antes.
const { loadPremiumArt } = await import('../src/components/ui/pet/premium-registry');
await loadPremiumArt();

const out = join(dirname(fileURLToPath(import.meta.url)), '../public/media/pets');
mkdirSync(out, { recursive: true });

for (const pet of PET_IDS) {
  const inner = renderToStaticMarkup(React.createElement(PetArt, { pet, uid: `p${pet}` }));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 132" width="240" height="264">${inner}</svg>\n`;
  writeFileSync(join(out, `${pet}.svg`), svg, 'utf8');
  console.log(`pets/${pet}.svg`);
}
