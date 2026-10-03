import { describe, expect, it } from 'vitest';
import { OrthographicCamera, Vector3 } from 'three';
import { frameMyPlantCamera, PLANT_CAMERA_FREE_ZOOM_RANGE, resolvePlantCameraOffset } from './camera-framing';
import { generatePlantTree } from './tree-generator';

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

  it('keeps the complete tree within the viewport after mobile and desktop resizing', () => {
    const viewports = [[320, 408], [360, 520], [390, 640], [768, 700], [832, 736]];
    for (const [width, height] of viewports) {
      const camera = cameraFor(width, height);
      for (const day of [0, 3, 6, 10, 15, 20, 30]) {
        const tree = generatePlantTree('camera-bounds', day, 'd0');
        frameMyPlantCamera(camera, width, height, tree.growth.height);
        const points = tree.trunk.flatMap((segment) => [segment.from, segment.to]);
        for (const cluster of tree.canopy) {
          const sprouting = day < 3;
          for (const directionX of [-1, 1]) {
            for (const directionY of [-1, 1]) {
              for (const directionZ of [-1, 1]) {
                points.push([
                  cluster.center[0] + directionX * cluster.radius * (sprouting ? 2.11 : 1.02),
                  cluster.center[1] + directionY * cluster.radius,
                  cluster.center[2] + directionZ * cluster.radius * (sprouting ? 0.9 : 0.92),
                ]);
              }
            }
          }
        }
        for (const point of points) {
          const projected = new Vector3(point[0] * tree.growth.scale * 1.08, point[1] * tree.growth.scale + 0.19, point[2] * tree.growth.scale * 1.08).project(camera);
          expect(Math.abs(projected.x)).toBeLessThan(0.94);
          expect(Math.abs(projected.y)).toBeLessThan(0.94);
          expect(Math.abs(projected.z)).toBeLessThan(1);
        }
      }
    }
  });
});
