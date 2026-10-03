import { execFileSync } from 'node:child_process';
import { extname, basename } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

const textExtensions = new Set(['.css', '.html', '.js', '.jsx', '.json', '.md', '.mjs', '.ps1', '.sql', '.ts', '.tsx', '.yml', '.yaml']);
const mojibakePattern = /\u00c3[\u0080-\u00bf]|\u00c3\u0192\u00c2|\u00e2[\u0080-\u00bf\u201a\u20ac\u201c\u201d]|\u00ef\u00bb\u00bf|\u00ef\u00bf\u00bd|\ufffd/u;
const brokenQuestionMarkPattern = /(?<![\/\p{L}\p{N}_])\p{L}+\?+\p{L}+\b|\bAt\?(?=\s+\d)/iu;
const questionMark = String.fromCharCode(63);
const encodingRegressionExamples = [
  { text: `N\u00e3o \u00e9 poss\u00edvel abrir a op${questionMark.repeat(2)}o.`, broken: true },
  { text: `Filtro At${questionMark} 10 min`, broken: true },
  { text: '/nutrition/foods?mode=recent', broken: false },
  { text: 'Tudo certo? Sim.', broken: false },
];
for (const sample of encodingRegressionExamples) {
  if (brokenQuestionMarkPattern.test(sample.text) !== sample.broken) {
    throw new Error(`Text encoding detector regression for: ${sample.text}`);
  }
}
const candidates = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
  .split(/\r?\n/)
  .filter(Boolean)
  .filter((file) => textExtensions.has(extname(file).toLowerCase()))
  .filter((file) => !/(?:^|\/)(?:node_modules|dist|build|coverage|\.next|\.vercel)(?:\/|$)/i.test(file))
  .filter((file) => !/(?:^|[-.])(?:package-lock|pnpm-lock|yarn\.lock)(?:\.|$)/i.test(basename(file)));
const existingCandidates = candidates.filter((file) => existsSync(file));

const findings = [];
function isUrlToken(line, index) {
  const tokenStart = Math.max(
    line.lastIndexOf(' ', index), line.lastIndexOf('"', index), line.lastIndexOf("'", index),
    line.lastIndexOf('`', index), line.lastIndexOf('(', index), line.lastIndexOf('[', index),
  ) + 1;
  const tokenEndCandidates = [' ', '"', "'", '`', ')', ']', ','];
  const tokenEnds = tokenEndCandidates.map((delimiter) => line.indexOf(delimiter, index)).filter((end) => end >= 0);
  const tokenEnd = tokenEnds.length ? Math.min(...tokenEnds) : line.length;
  return /^(?:https?:\/\/|\/|\.{1,2}\/)/iu.test(line.slice(tokenStart, tokenEnd));
}
// Queries de assets locais (Vite ?raw) são URLs válidas, assim como as absolutas.
for (const sample of [
  { text: "import styles from './myplant.css?raw';", url: true },
  { text: "import styles from '../myplant.css?raw';", url: true },
  { text: `Mensagem com op${questionMark.repeat(2)}o quebrada`, url: false },
]) {
  const match = sample.text.match(brokenQuestionMarkPattern);
  if (!match || isUrlToken(sample.text, match.index ?? 0) !== sample.url) {
    throw new Error(`Text encoding URL detector regression for: ${sample.text}`);
  }
}
for (const file of existingCandidates) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    const suspiciousQuestion = line.match(brokenQuestionMarkPattern);
    const questionMarkInUrl = suspiciousQuestion && isUrlToken(line, suspiciousQuestion.index ?? 0);
    if (mojibakePattern.test(line) || (suspiciousQuestion && !questionMarkInUrl)) findings.push(`${file}:${index + 1}`);
  });
}

if (findings.length) {
  console.error(`Possible mojibake found in ${findings.length} line(s):\n${findings.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`Text encoding check passed (${existingCandidates.length} source/documentation files scanned).`);
}
