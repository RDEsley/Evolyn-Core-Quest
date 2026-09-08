import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'shared', 'exercise-media.json'), 'utf8'));
const [slug, input] = process.argv.slice(2);
if (!slug || !input || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  console.error('Uso: node scripts/prepare-exercise-media.mjs <slug> <arquivo-fonte>');
  process.exit(1);
}

if (!manifest.items.some((item) => item.slug === slug)) {
  console.error(`Slug não pertence ao catálogo ativo: ${slug}`);
  process.exit(1);
}

const source = resolve(input);
if (!existsSync(source)) {
  console.error(`Fonte não encontrada: ${source}`);
  process.exit(1);
}

const ffmpegCheck = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', shell: false });
if (ffmpegCheck.error || ffmpegCheck.status !== 0) {
  console.error('ffmpeg não está disponível no PATH. Nenhum arquivo foi criado.');
  process.exit(1);
}

const outputDirectory = join(root, 'artifacts', 'exercise-media');
mkdirSync(outputDirectory, { recursive: true });
const output = join(outputDirectory, `${slug}.gif`);
const filter =
  "fps=15,scale=640:480:force_original_aspect_ratio=decrease:flags=lanczos,pad=640:480:(ow-iw)/2:(oh-ih)/2:color=0xf7faf8,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3";
const conversion = spawnSync(
  'ffmpeg',
  ['-y', '-i', source, '-filter_complex', filter, '-loop', '0', output],
  { stdio: 'inherit', shell: false },
);
if (conversion.error || conversion.status !== 0) process.exit(conversion.status ?? 1);

const gifsicleCheck = spawnSync('gifsicle', ['--version'], { stdio: 'ignore', shell: false });
if (!gifsicleCheck.error && gifsicleCheck.status === 0) {
  const optimized = spawnSync('gifsicle', ['-O3', '--colors', '256', '-b', output], {
    stdio: 'inherit',
    shell: false,
  });
  if (optimized.error || optimized.status !== 0) process.exit(optimized.status ?? 1);
}

console.log(`Candidato gerado em ${output}`);
console.log('Revise técnica, loop, licença e tamanho antes de copiar ao runtime e marcar como ready.');
