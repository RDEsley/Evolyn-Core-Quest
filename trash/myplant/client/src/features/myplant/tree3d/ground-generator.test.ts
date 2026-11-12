import { describe, expect, it } from 'vitest';
import { generateGrassBlades, generateGroundBlooms, generateGroundTiles, GROUND_SURFACE_Y, GROUND_TILE_DEPTH, GROUND_TILE_WIDTH, type GroundTile } from './ground-generator';

function groundTileAt(tiles: readonly GroundTile[], x: number, z: number) {
  return tiles.find((tile) => Math.abs(x - tile.position[0]) <= GROUND_TILE_WIDTH / 2
    && Math.abs(z - tile.position[2]) <= GROUND_TILE_DEPTH / 2);
}

describe('MyPlant ground decoration', () => {
  it('roots every rotated grass blade on a real tile across different islands', () => {
    for (let index = 0; index < 100; index += 1) {
      const seed = `garden-${index}`;
      const tiles = generateGroundTiles(seed);
      const blades = generateGrassBlades(seed, tiles, 3);
      for (const blade of blades) {
        const [x, y, z] = blade.position;
        const tile = groundTileAt(tiles, x, z);
        expect(tile).toBeDefined();
        const surface = tile!.position[1] + GROUND_SURFACE_Y;
        expect(y - blade.scale[1] / 2).toBeCloseTo(surface - 0.006);
        // All four corners must remain over the same tile, including clipped island corners.
        for (const directionX of [-1, 1]) {
          for (const directionZ of [-1, 1]) {
            const localX = blade.scale[0] / 2 * directionX;
            const localZ = blade.scale[2] / 2 * directionZ;
            const cornerX = x + localX * Math.cos(blade.rotation) + localZ * Math.sin(blade.rotation);
            const cornerZ = z - localX * Math.sin(blade.rotation) + localZ * Math.cos(blade.rotation);
            expect(groundTileAt(tiles, cornerX, cornerZ)).toBe(tile);
          }
        }
      }
    }
  });

  it('gives bloom flowers a stem rooted at the supporting tile height', () => {
    for (let index = 0; index < 30; index += 1) {
      const seed = `bloom-${index}`;
      const tiles = generateGroundTiles(seed);
      const blooms = generateGroundBlooms(seed, tiles, 3);
      for (const bloom of blooms) {
        const tile = groundTileAt(tiles, bloom.position[0], bloom.position[2]);
        expect(tile).toBeDefined();
        expect(bloom.surfaceY).toBeCloseTo(tile!.position[1] + GROUND_SURFACE_Y);
        expect(bloom.position[1] - bloom.stemHeight).toBeCloseTo(bloom.surfaceY);
      }
    }
  });

  it('keeps island decoration stable for a plant seed', () => {
    const tiles = generateGroundTiles('same-garden');
    expect(generateGroundTiles('same-garden')).toEqual(tiles);
    expect(generateGrassBlades('same-garden', tiles, 3)).toEqual(generateGrassBlades('same-garden', tiles, 3));
    expect(generateGroundBlooms('same-garden', tiles, 3)).toEqual(generateGroundBlooms('same-garden', tiles, 3));
  });
});
