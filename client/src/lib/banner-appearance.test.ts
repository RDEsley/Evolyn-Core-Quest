import { describe, expect, it } from 'vitest';
import { COSMETICS } from '@shared/cosmetics';
import { resolveBannerAppearance } from './banner-appearance';

describe('banner surface appearance', () => {
  it.each(COSMETICS.filter((item) => item.kind === 'banner'))(
    'resolves the current catalog skin $id without falling back',
    ({ id }) => {
      const banner = resolveBannerAppearance(id);
      expect(banner.key).toBe(id.replace('fundo_', ''));
      expect(banner.className).toContain(`game-card-banner--${banner.key}`);
      expect(banner.className).toContain(`game-banner--${banner.tone}`);
      expect(banner.isDefault).toBe(id === 'fundo_padrao');
    },
  );

  it.each(['fundo_praia', 'fundo_ceu', 'fundo_nevasca'])(
    'uses dark text over the light skin %s',
    (id) => expect(resolveBannerAppearance(id).tone).toBe('light'),
  );

  it.each([undefined, null, '', 'fundo_deleted', '__proto__', 'constructor', 'fundo_ceu injected'])(
    'falls back for the invalid persisted skin %s',
    (id) => expect(resolveBannerAppearance(id)).toBe(resolveBannerAppearance('fundo_padrao')),
  );
});
