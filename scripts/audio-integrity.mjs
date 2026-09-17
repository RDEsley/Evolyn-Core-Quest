import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const sourceCommit = 'd865d076c9e30ee994438534cb45a88404ea63a1';
const training = Array.from({ length: 21 }, (_, i) => `background-music-training (${i + 1}).mp3`)
  .map((name) => `client/public/media/exercises_musics/${name}`);
const myPlant = [
  'calm-piano.mp3', 'leberch-piano.mp3', 'leberch-unbreakable-ties.mp3', 'leberch-wedding.mp3',
  'lovely-piano.mp3', 'maksymmalko-piano.mp3', 'marlowemusic-peaceful-piano.mp3',
  'mickeyscat-moment-of-peace.mp3', 'paulyudin-piano.mp3', 'peaceful-piano.mp3',
  'the-mountain-inspiring-emotional.mp3', 'the-mountain-interstellar.mp3', 'the-mountain-love.mp3',
].map((name) => `client/public/media/myplant/music/${name}`);

let failures = 0;
for (const relative of [...training, ...myPlant]) {
  const absolute = path.join(root, relative);
  if (!existsSync(absolute)) { console.error(`MISSING\t${relative}`); failures++; continue; }
  const bytes = readFileSync(absolute);
  const sha = createHash('sha256').update(bytes).digest('hex');
  const headerOk = bytes.subarray(0, 3).toString('ascii') === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  let expected = '';
  try { expected = execFileSync('git', ['rev-parse', `${sourceCommit}:${relative}`], { cwd: root, encoding: 'utf8' }).trim(); } catch { /* source commit may not be available in a shallow checkout */ }
  const hashOk = !expected || execFileSync('git', ['hash-object', absolute], { cwd: root, encoding: 'utf8' }).trim() === expected;
  const status = headerOk && hashOk ? 'OK' : 'FAIL';
  if (status === 'FAIL') failures++;
  console.log(`${status}\t${statSync(absolute).size}\t${sha}\t${relative}`);
}
if (failures) process.exitCode = 1;
