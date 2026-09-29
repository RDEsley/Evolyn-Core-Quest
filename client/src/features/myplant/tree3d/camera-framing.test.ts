import { describe, expect, it } from 'vitest';
import { stepPlantCameraYawReturn } from './camera-framing';

describe('MyPlant camera yaw return', () => {
  it('eases a limited drag back to its neutral angle', () => {
    let yaw = 0.27;
    for (let frame = 0; frame < 90 && yaw !== 0; frame += 1) {
      const nextYaw = stepPlantCameraYawReturn(yaw, 1 / 60);
      expect(Math.abs(nextYaw)).toBeLessThanOrEqual(Math.abs(yaw));
      yaw = nextYaw;
    }
    expect(yaw).toBe(0);
  });

  it('keeps the return direction for negative yaw and ignores invalid frame deltas', () => {
    expect(stepPlantCameraYawReturn(-0.2, 1 / 60)).toBeLessThan(0);
    expect(stepPlantCameraYawReturn(0.2, 0)).toBe(0.2);
    expect(stepPlantCameraYawReturn(0.2, Number.NaN)).toBe(0.2);
    expect(stepPlantCameraYawReturn(Number.NaN, 1 / 60)).toBe(0);
  });
});
