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

export const PLANT_STAGE_VISUALS: Record<PlantStage, PlantStageVisualConfig> = {
  d0: { scale: 0.72, xPct: 0, yPct: 5, showFace: false },
  d1: { scale: 0.76, xPct: 0, yPct: 1, showFace: false },
  d2: { scale: 0.8, xPct: 0, yPct: -2, showFace: false },
  d3: { scale: 0.84, xPct: 0, yPct: -5, showFace: false },
  d4: { scale: 0.88, xPct: 0, yPct: -7, showFace: false },
  d5: { scale: 0.92, xPct: 0, yPct: -9, showFace: true, face: { xPct: 50, yPct: 64, scale: 0.78, eyeGap: 22 } },
  d6: { scale: 0.98, xPct: 0, yPct: -11, showFace: true, face: { xPct: 50, yPct: 66, scale: 0.88, eyeGap: 23 } },
  d7: { scale: 1.02, xPct: 0, yPct: -13, showFace: true, face: { xPct: 51, yPct: 68, scale: 0.96, eyeGap: 24 } },
};

export const MYPLANT_MUSIC_TRACKS = [
  'calm-piano.mp3',
  'leberch-piano.mp3',
  'leberch-unbreakable-ties.mp3',
  'leberch-wedding.mp3',
  'lovely-piano.mp3',
  'maksymmalko-piano.mp3',
  'marlowemusic-peaceful-piano.mp3',
  'mickeyscat-moment-of-peace.mp3',
  'paulyudin-piano.mp3',
  'peaceful-piano.mp3',
  'the-mountain-inspiring-emotional.mp3',
  'the-mountain-interstellar.mp3',
  'the-mountain-love.mp3',
].map((name) => `${ROOT}/music/${name}`);
