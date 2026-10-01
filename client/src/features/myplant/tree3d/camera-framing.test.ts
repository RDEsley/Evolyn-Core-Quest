import { describe, expect, it } from 'vitest';
import { OrthographicCamera } from 'three';
import { frameMyPlantCamera, PLANT_CAMERA_FREE_ZOOM_RANGE, resolvePlantCameraOffset } from './camera-framing';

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
    expect(camera.position.y).toBeCloseTo(8.37);
    expect(resolvePlantCameraOffset(20, 4.55)).toBeCloseTo(0.82);
    expect(resolvePlantCameraOffset(-20, 0.78)).toBeCloseTo(-0.32);

    frameMyPlantCamera(camera, 768, 700, 4.55, 0);
    expect(camera.position.y).toBeCloseTo(7.55);
  });

  it('allows a closer free-camera zoom while keeping its range bounded', () => {
    const camera = cameraFor(390, 700);
    const baseZoom = frameMyPlantCamera(camera, 390, 700, 2.8);
    frameMyPlantCamera(camera, 390, 700, 2.8, 0, baseZoom * 2, PLANT_CAMERA_FREE_ZOOM_RANGE);
    expect(camera.zoom).toBeCloseTo(baseZoom * 2);
    frameMyPlantCamera(camera, 390, 700, 2.8, 0, baseZoom * 3, PLANT_CAMERA_FREE_ZOOM_RANGE);
    expect(camera.zoom).toBeCloseTo(baseZoom * PLANT_CAMERA_FREE_ZOOM_RANGE[1]);
  });
});
