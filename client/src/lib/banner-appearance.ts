type BannerTone = 'light' | 'dark';

interface BannerAppearance {
  key: string;
  tone: BannerTone;
  isDefault: boolean;
  className: string;
}

/** Contrast belongs to the surface, rather than the raw decorative background. */
const BANNER_TONES: Record<string, BannerTone> = {
  padrao: 'light',
  aurora: 'dark',
  vulcao: 'dark',
  galaxia: 'dark',
  dojo: 'dark',
  floresta: 'dark',
  praia: 'light',
  templo: 'dark',
  neon: 'dark',
  oceano: 'dark',
  ceu: 'light',
  montanhas: 'dark',
  nevasca: 'light',
  brasil: 'dark',
};

const BANNER_APPEARANCES: Record<string, BannerAppearance> = Object.fromEntries(
  Object.entries(BANNER_TONES).map(([key, tone]) => [
    `fundo_${key}`,
    {
      key,
      tone,
      isDefault: key === 'padrao',
      className: `game-card-banner--${key} game-banner--${tone}`,
    },
  ]),
);

/** Invalid or stale IDs keep the normal surface; never create arbitrary CSS classes. */
export function resolveBannerAppearance(bannerId?: string | null): BannerAppearance {
  return (bannerId && Object.hasOwn(BANNER_APPEARANCES, bannerId)
    ? BANNER_APPEARANCES[bannerId]
    : undefined) ?? BANNER_APPEARANCES.fundo_padrao;
}
