import type { PlantStage, PlantStageVisualConfig } from '@shared/myplant';

const ROOT = '/media/myplant';

export const MYPLANT_STAGE_ASSETS: Record<PlantStage, string> = {
  d0: `${ROOT}/plants/sprout-01/stage-d0.png`,
  d1: `${ROOT}/plants/sprout-01/stage-d1.png`,
  d2: `${ROOT}/plants/sprout-01/stage-d2.png`,
  d3: `${ROOT}/plants/sprout-01/stage-d3.png`,
  d4: `${ROOT}/plants/sprout-01/stage-d4.png`,
  d5: `${ROOT}/plants/sprout-01/stage-d5.png`,
  d6: `${ROOT}/plants/sprout-01/stage-d6.png`,
  d7: `${ROOT}/plants/sprout-01/stage-d7.png`,
};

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

export const PLANT_STAGE_VISUALS: Record<PlantStage, PlantStageVisualConfig> = {
  d0: { scale: 0.78, xPct: 0, yPct: 4, showFace: false },
  d1: { scale: 0.74, xPct: 0, yPct: 2, showFace: false },
  d2: { scale: 0.78, xPct: 0, yPct: 0, showFace: false },
  d3: { scale: 0.74, xPct: 0, yPct: 3, showFace: true, face: { xPct: 50, yPct: 61, scale: 0.62, eyeGap: 18 } },
  d4: { scale: 0.82, xPct: 0, yPct: 0, showFace: true, face: { xPct: 50, yPct: 63, scale: 0.7, eyeGap: 20 } },
  d5: { scale: 0.9, xPct: 0, yPct: -5, showFace: true, face: { xPct: 50, yPct: 64, scale: 0.78, eyeGap: 22 } },
  d6: { scale: 0.96, xPct: 0, yPct: -7, showFace: true, face: { xPct: 50, yPct: 66, scale: 0.88, eyeGap: 23 } },
  d7: { scale: 1, xPct: 0, yPct: -8, showFace: true, face: { xPct: 51, yPct: 68, scale: 0.96, eyeGap: 24 } },
};

const MYPLANT_MUSIC_FILENAMES = [
  'calm-piano.mp3', 'leberch-piano.mp3', 'leberch-unbreakable-ties.mp3', 'leberch-wedding.mp3',
  'lovely-piano.mp3', 'maksymmalko-piano.mp3', 'marlowemusic-peaceful-piano.mp3',
  'mickeyscat-moment-of-peace.mp3', 'paulyudin-piano.mp3', 'peaceful-piano.mp3',
  'the-mountain-inspiring-emotional.mp3', 'the-mountain-interstellar.mp3', 'the-mountain-love.mp3',
] as const;

export const MYPLANT_MUSIC_TRACKS = MYPLANT_MUSIC_FILENAMES.map(
  (fileName) => `${ROOT}/music/${encodeURIComponent(fileName)}`,
);
