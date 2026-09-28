const ROOT = '/media/myplant';

export const MYPLANT_POT_ASSETS = {
  back: `${ROOT}/pots/default/back.png`,
  front: `${ROOT}/pots/default/front.png`,
} as const;

export const MYPLANT_BEE_LOTTIE = `${ROOT}/environment/Flying-Bee.json`;
export const MYPLANT_BUTTERFLY_LOTTIE = `${ROOT}/environment/Butterfly.json`;

/** Common passive leaves (green). All plant variants participate in the random pool. */
export const MYPLANT_LEAF_GREEN_VARIANTS = [
  `${ROOT}/leaves/leaf-plant-variant-1.png`,
  `${ROOT}/leaves/leaf-plant-variant-2.png`,
  `${ROOT}/leaves/leaf-plant-variant-3.png`,
  `${ROOT}/leaves/leaf-plant-variant-4.png`,
  `${ROOT}/leaves/leaf-plant-variant-5.png`,
  `${ROOT}/leaves/leaf-plant-variant-6.png`,
] as const;

/** Only when the plant actually drops a Folha dourada. */
export const MYPLANT_LEAF_GOLDEN_SRC = `${ROOT}/leaves/leaf-golden.png`;


export function resolveMyPlantLeafVariant(tone: 'green' | 'golden', variantIndex: number): string {
  if (tone === 'golden') return MYPLANT_LEAF_GOLDEN_SRC;
  return MYPLANT_LEAF_GREEN_VARIANTS[Math.abs(variantIndex) % MYPLANT_LEAF_GREEN_VARIANTS.length]
    ?? MYPLANT_LEAF_GREEN_VARIANTS[0];
}

const MYPLANT_MUSIC_FILENAMES = [
  'calm-piano.mp3', 'leberch-piano.mp3', 'leberch-unbreakable-ties.mp3', 'leberch-wedding.mp3',
  'lovely-piano.mp3', 'maksymmalko-piano.mp3', 'marlowemusic-peaceful-piano.mp3',
  'mickeyscat-moment-of-peace.mp3', 'paulyudin-piano.mp3', 'peaceful-piano.mp3',
  'the-mountain-inspiring-emotional.mp3', 'the-mountain-interstellar.mp3', 'the-mountain-love.mp3',
] as const;

export const MYPLANT_MUSIC_TRACKS = MYPLANT_MUSIC_FILENAMES.map(
  (fileName) => `${ROOT}/music/${encodeURIComponent(fileName)}`,
);
