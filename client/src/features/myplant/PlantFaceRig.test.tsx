import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { PLANT_STAGE_VISUALS } from './myplant-assets';
import { PlantFaceRig } from './PlantFaceRig';

describe('PlantFaceRig eye spacing', () => {
  it.each(['d3', 'd4', 'd5', 'd6', 'd7'] as const)(
    'keeps the eyes symmetric and sleep expression aligned for %s',
    (stage) => {
      const layout = PLANT_STAGE_VISUALS[stage].face;
      if (!layout) throw new Error(`Missing face layout for ${stage}`);

      const awake = render(<PlantFaceRig expression="happy" gaze="center" blinking={false} layout={layout} />);
      const eyes = awake.container.querySelectorAll('ellipse[stroke="#263820"]');
      const leftX = Number(eyes[0]?.getAttribute('cx'));
      const rightX = Number(eyes[1]?.getAttribute('cx'));
      expect(leftX).toBeCloseTo(100 - layout.eyeGap * 1.48);
      expect(rightX).toBeCloseTo(100 + layout.eyeGap * 1.48);
      expect(leftX + rightX).toBeCloseTo(200);

      awake.unmount();
      const asleep = render(<PlantFaceRig expression="sleep" gaze="center" blinking={false} layout={layout} />);
      const paths = asleep.container.querySelectorAll('.myplant-face__sleep path');
      const leftCenter = Number(paths[0]?.getAttribute('d')?.match(/Q([\d.]+)/)?.[1]);
      const rightCenter = Number(paths[1]?.getAttribute('d')?.match(/Q([\d.]+)/)?.[1]);
      expect(leftCenter).toBeCloseTo(100 - layout.eyeGap * 1.48);
      expect(rightCenter).toBeCloseTo(100 + layout.eyeGap * 1.48);
    },
  );
});
