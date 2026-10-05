import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const css = read('client/src/styles/calendar-week.css');

function luminance(channels: number[]): number {
  return channels.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }).reduce((total, value, i) => total + value * [0.2126, 0.7152, 0.0722][i], 0);
}

function contrast(foreground: number[], background: number[]): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe('equipped banner surface contrast', () => {
  it.each(['dark', 'light'])('keeps the %s palette readable even over an extreme decorative color', (tone) => {
    const block = css.match(new RegExp(`\\.game-banner--${tone} \\{([^}]+)\\}`))?.[1];
    expect(block).toBeDefined();
    const scrim = block!.match(/--banner-content-scrim:\s*rgba\(([^)]+)\)/)![1].split(',').map(Number);
    for (const property of ['text', 'secondary', 'accent']) {
      const hex = block!.match(new RegExp(`--banner-${property}:\\s*#([a-f\\d]{6})`, 'i'))![1];
      const foreground = hex.match(/.{2}/g)!.map((channel) => parseInt(channel, 16));
      for (const extreme of [0, 255]) {
        const background = scrim.slice(0, 3).map((value) => value * scrim[3] + extreme * (1 - scrim[3]));
        expect(contrast(foreground, background), `${tone}/${property} over ${extreme}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('applies a shared scrim and foreground to the fixed navbar while preserving safe area and motion', () => {
    const navbar = read('client/src/styles/navbar.css');
    expect(navbar).toMatch(/\.top-navbar--skinned::before\s*\{\s*background:\s*var\(--banner-content-scrim\)/);
    expect(navbar).toMatch(/padding-top:\s*env\(safe-area-inset-top/);
    expect(navbar).toContain('@media (min-width: 768px)');
    expect(navbar).toContain('@media (prefers-reduced-motion: reduce)');
    expect(navbar).toContain('animation: top-navbar-xp-land');
    expect(navbar).not.toContain('backdrop-filter');
    for (const surface of ['calendar-week', 'dashboard-hero']) {
      expect(read(`client/src/styles/${surface}.css`)).toContain('background: var(--banner-content-scrim');
    }
  });
});
