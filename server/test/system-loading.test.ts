import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SYSTEM_LOADING_ASSET, SYSTEM_LOADING_STYLE } from '../../client/src/config/system-loading.js';

const assetsDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../../client/public/assets');

describe('asset do loading Evolyn', () => {
  it('usa a arte nova com URL vinculada ao pacote original preservado', () => {
    const original = readFileSync(resolve(assetsDirectory, 'loading_evolyn.lottie'));
    const hash = createHash('sha256').update(original).digest('hex').slice(0, 12);
    expect(SYSTEM_LOADING_STYLE).toBe('evolyn');
    expect(SYSTEM_LOADING_ASSET).toBe(`/assets/loading_evolyn.json?v=${hash}`);
    expect(original.subarray(0, 2).toString()).toBe('PK');
  });

  it('mantém JSON autossuficiente compatível com o player existente', () => {
    const asset = JSON.parse(readFileSync(resolve(assetsDirectory, 'loading_evolyn.json'), 'utf8'));
    expect(asset.w).toBe(500);
    expect(asset.h).toBe(500);
    expect(asset.fr).toBe(30);
    expect(asset.op - asset.ip).toBe(180);
    expect(asset.layers.length).toBeGreaterThan(0);
    expect(asset.assets.some((item: { p?: string; e?: number }) => item.p && !item.e)).toBe(false);
  });
});
