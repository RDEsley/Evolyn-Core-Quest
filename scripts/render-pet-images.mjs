// Gera os PNGs dos pets (ícones de aviso) e as imagens de compartilhamento (Open Graph)
// a partir de client/public/media/pets/*.svg. Precisa do Google Chrome instalado e do
// puppeteer-core disponível (npx --yes -p puppeteer-core@24 node scripts/render-pet-images.mjs).
// Uso: node scripts/render-pet-images.mjs [caminho-do-chrome]
import { copyFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'client/public');
const chrome = process.argv[2] ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
// Todos os pets com SVG gerado (scripts/render-pet-svgs.tsx).
const androidDrawables = join(root, 'android/app/src/main/res/drawable-nodpi');
mkdirSync(androidDrawables, { recursive: true });
const PETS = readdirSync(join(pub, 'media/pets')).filter((file) => file.endsWith('.svg')).map((file) => file.slice(0, -4));

const font = (file) => `data:font/woff2;base64,${readFileSync(join(pub, 'fonts', file)).toString('base64')}`;
const logo = `data:image/png;base64,${readFileSync(join(pub, 'brand/favicon-192.png')).toString('base64')}`;
const fontCss = `
  @font-face { font-family: Baloo; src: url(${font('baloo2-latin-wght.woff2')}); font-weight: 400 800; }
  @font-face { font-family: Jakarta; src: url(${font('plus-jakarta-sans-latin-wght.woff2')}); font-weight: 400 800; }`;

mkdirSync(join(pub, 'media/og'), { recursive: true });
const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new' });
const page = await browser.newPage();

async function shot(html, width, height, path, transparent = false) {
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  // Compartilhamento em JPEG (leve); ícones em PNG transparente.
  const jpeg = path.endsWith('.jpg');
  await page.screenshot({ path, omitBackground: transparent, type: jpeg ? 'jpeg' : 'png', ...(jpeg ? { quality: 86 } : {}) });
}

const svgOf = (pet) => readFileSync(join(pub, 'media/pets', `${pet}.svg`), 'utf8');

// Ícones transparentes 192 e 512 (avisos e Android).
for (const pet of PETS) {
  for (const size of [192, 512]) {
    const html = `<html><head><meta charset="utf-8" /></head><body style="margin:0;background:transparent;display:grid;place-items:center;width:${size}px;height:${size}px">
      <div style="width:${Math.round(size * 0.86)}px">${svgOf(pet).replace(/width="240" height="264"/, 'width="100%" height="100%"')}</div></body></html>`;
    await shot(html, size, size, join(pub, 'media/pets', `${pet}-${size}.png`), true);
  }
  // Android: o ícone grande dos avisos nativos só aceita recurso drawable (`pet_<id>`).
  copyFileSync(join(pub, 'media/pets', `${pet}-192.png`), join(androidDrawables, `pet_${pet}.png`));
}

function ogHtml({ pet, title, subtitle, chip }) {
  return `<html><head><meta charset="utf-8" /><style>${fontCss}
    body { margin: 0; width: 1200px; height: 630px; overflow: hidden; font-family: Jakarta, sans-serif; color: #fff;
      background: radial-gradient(circle at 18% 20%, rgb(137 116 255 / .55), transparent 45%),
                  radial-gradient(circle at 85% 90%, rgb(95 227 145 / .25), transparent 40%),
                  linear-gradient(160deg, #3a3f7d, #23275a); }
    .wrap { display: grid; grid-template-columns: 470px 1fr; align-items: center; height: 100%; padding: 0 70px 0 40px; box-sizing: border-box; }
    .pet { position: relative; display: grid; place-items: center; }
    .pet::before { content: ''; position: absolute; width: 400px; height: 400px; border-radius: 50%; background: radial-gradient(circle, rgb(143 240 179 / .35), transparent 65%); }
    .pet svg { position: relative; width: 380px; height: 418px; }
    .brand { display: flex; align-items: center; gap: 16px; font: 800 52px Baloo, sans-serif; }
    .brand img { width: 64px; height: 64px; object-fit: contain; }
    h1 { margin: 26px 0 14px; font: 800 66px/1.05 Baloo, sans-serif; letter-spacing: -.01em; }
    p { margin: 0; font-size: 30px; line-height: 1.35; color: #dddafa; font-weight: 600; }
    .chip { display: inline-block; margin-top: 30px; padding: 12px 26px; border-radius: 999px; background: #5fe391; color: #06301b; font: 800 28px Baloo, sans-serif; box-shadow: 0 5px 0 #2fae63; }
    </style></head><body><div class="wrap">
      <div class="pet">${svgOf(pet).replace(/width="240" height="264"/, '')}</div>
      <div><div class="brand"><img src="${logo}" alt="" />Evolyn</div>
      <h1>${title}</h1><p>${subtitle}</p>${chip ? `<span class="chip">${chip}</span>` : ''}</div>
    </div></body></html>`;
}

await shot(
  ogHtml({ pet: 'classico', title: 'Plantando a sua evolução.', subtitle: 'Rotina com avisos na hora certa, treino e alimentação num só lugar.', chip: 'Grátis · evolyn-core-quest.vercel.app' }),
  1200, 630, join(pub, 'media/og/og-default.jpg'),
);
for (const pet of PETS) {
  await shot(
    ogHtml({ pet, title: 'Bora evoluir junto?', subtitle: 'Me adiciona no Evolyn: rotina, treino e alimentação com um assistente que avisa na hora certa.', chip: 'Aceitar convite' }),
    1200, 630, join(pub, 'media/og', `pet-${pet}.jpg`),
  );
}
await browser.close();
console.log('imagens dos pets geradas');
