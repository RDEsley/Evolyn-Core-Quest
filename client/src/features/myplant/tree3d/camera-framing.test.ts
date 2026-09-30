import { describe, expect, it } from 'vitest';
import { OrthographicCamera } from 'three';
import { frameMyPlantCamera, resolvePlantCameraOffset } from './camera-framing';

function cameraFor(width: number, height: number) {
  return new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 80);
}

describe('MyPlant camera framing', () => {
  it('frames seedling stages closer while keeping the mature zoom within the scene bounds', () => {
    const seedlingZoom = frameMyPlantCamera(cameraFor(320, 480), 320, 480, 0.78);
    const matureZoom = frameMyPlantCamera(cameraFor(320, 480), 320, 480, 4.55);

    expect(seedlingZoom).toBeGreaterThan(matureZoom);
    expect(seedlingZoom / matureZoom).toBeCloseTo(1.18 / (0.72 * 0.8));
  });

  it('limits vertical camera offsets and restores canonical framing', () => {
    const camera = cameraFor(768, 700);
    frameMyPlantCamera(camera, 768, 700, 4.55, 20);
    expect(camera.position.y).toBeCloseTo(8.07);
    expect(resolvePlantCameraOffset(20, 4.55)).toBeCloseTo(0.52);
    expect(resolvePlantCameraOffset(-20, 0.78)).toBeCloseTo(-0.22);

    frameMyPlantCamera(camera, 768, 700, 4.55, 0);
    expect(camera.position.y).toBeCloseTo(7.55);
  });
});
