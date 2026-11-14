import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const readSrc = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('share card identity', () => {
  it('uses current Evolyn styling and real workout/user data', () => {
    const card = readSrc('client/src/components/share/ShareCard.tsx');
    const css = readSrc('client/src/styles/share-card.css');
    const victory = readSrc('client/src/components/player/WorkoutVictoryScreen.tsx');

    expect(card).toContain('resolveEquippedTitle');
    expect(card).toContain('xpLevelFromTotal');
    // O pet da pessoa é o herói da arte.
    expect(card).toContain('<Broto pet={pet}');
    expect(card).toContain('resolvePetId');
    expect(victory).toContain('user={user}');
    expect(card).toContain('resolveCosmeticos');
    expect(victory).toContain('leavesGained: abdoriaGained');
    expect(victory).toContain('durationLabel');
    expect(css).toContain('linear-gradient(165deg, #3a3f7d');
    expect(css).not.toMatch(/Press Start 2P|#1e1b4b|#312e81/);
  });

  it('waits for embedded images before exporting the PNG', () => {
    const exporter = readSrc('client/src/lib/share-card.ts');
    expect(exporter).toContain("querySelectorAll('img')");
    expect(exporter).toContain('image.decode');
    expect(exporter).toContain("backgroundColor: '#2d3166'");
    expect(exporter).not.toContain('ofensiva');
  });
});
