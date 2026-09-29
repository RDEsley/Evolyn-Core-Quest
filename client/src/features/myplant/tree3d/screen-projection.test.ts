import { describe, expect, it } from 'vitest';
import { projectNdcToScreen } from './screen-projection';

describe('MyPlant actor screen projection', () => {
  it.each([
    [{ x: -0.8, y: 0.8, z: 0 }, { width: 320, height: 560 }, { x: 32, y: 56 }],
    [{ x: 0, y: 0, z: 0 }, { width: 390, height: 720 }, { x: 195, y: 360 }],
    [{ x: 0.9, y: -0.9, z: 0 }, { width: 1440, height: 900 }, { x: 1368, y: 855 }],
  ])('maps NDC coordinates to viewport pixels', (point, viewport, expected) => {
    const projected = projectNdcToScreen(point, viewport);
    expect(projected?.x).toBeCloseTo(expected.x);
    expect(projected?.y).toBeCloseTo(expected.y);
  });

  it('hides anchors outside the camera and rejects zero-sized viewports', () => {
    expect(projectNdcToScreen({ x: 1.01, y: 0, z: 0 }, { width: 390, height: 720 })).toBeNull();
    expect(projectNdcToScreen({ x: -1, y: 0, z: 0 }, { width: 390, height: 720 })).toBeNull();
    expect(projectNdcToScreen({ x: 0, y: 0, z: -1.1 }, { width: 390, height: 720 })).toBeNull();
    expect(projectNdcToScreen({ x: 0, y: 0, z: 0 }, { width: 0, height: 720 })).toBeNull();
  });
});
