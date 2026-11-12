// Injeta no service worker publicado a lista de arquivos do app e o build.
// Roda depois do `vite build` (ver client/package.json).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'client/dist');
const MAX_FILE_BYTES = 3 * 1024 * 1024;
const SKIP = [
  /^sw\.js$/,
  /^version\.json$/,
  /\.map$/,
  // Mídia entra no cache sob demanda, na primeira vez que é usada (ver sw.js).
  /^media\//,
];

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const files = walk(dist)
  .map((file) => ({ path: relative(dist, file).split(sep).join('/'), size: statSync(file).size }))
  .filter(({ path, size }) => size <= MAX_FILE_BYTES && !SKIP.some((pattern) => pattern.test(path)));

const version = JSON.parse(readFileSync(join(dist, 'version.json'), 'utf8'));
const precache = files.map(({ path }) => `/${path}`);
const header = [
  `self.__EVOLYN_BUILD__ = ${JSON.stringify(String(version.build).slice(0, 12))};`,
  `self.__EVOLYN_PRECACHE__ = ${JSON.stringify(precache)};`,
  '',
].join('\n');

const swPath = join(dist, 'sw.js');
writeFileSync(swPath, header + readFileSync(swPath, 'utf8'), 'utf8');

const totalMb = files.reduce((sum, file) => sum + file.size, 0) / (1024 * 1024);
console.log(
  `sw: ${precache.length} arquivos no precache (${totalMb.toFixed(1)} MB), build ${String(version.build).slice(0, 7)}`,
);
