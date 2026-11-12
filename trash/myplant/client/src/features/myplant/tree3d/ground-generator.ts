import type { TreePoint } from './tree3d.types';

export interface GroundTile {
  position: TreePoint;
  tone: number;
  edge: boolean;
}

export const GROUND_TILE_WIDTH = 0.575;
export const GROUND_TILE_DEPTH = 0.555;
export const GROUND_SURFACE_Y = 0.185;
export const GROUND_GRASS_HEIGHT = 0.13;

function groundSeededValue(seed: string, index: number) {
  let state = 2166136261;
  for (let cursor = 0; cursor < seed.length; cursor += 1) {
    state = Math.imul(state ^ seed.charCodeAt(cursor), 16777619);
  }
  state = Math.imul(state ^ index, 16777619);
  state += 0x6d2b79f5;
  return (Math.imul(state ^ (state >>> 15), state | 1) >>> 0) / 4294967296;
}

export function generateGroundTiles(seed: string): GroundTile[] {
  const tiles: GroundTile[] = [];
  for (let z = -2; z <= 2; z += 1) {
    for (let x = -3; x <= 3; x += 1) {
      if (Math.abs(x) === 3 && Math.abs(z) === 2) continue;
      const edge = Math.abs(x) === 3 || Math.abs(z) === 2;
      const index = (z + 2) * 7 + x + 3;
      tiles.push({
        position: [x * 0.58, edge && groundSeededValue(seed, index * 2) < 1 / 3 ? 0.035 : 0, z * 0.56],
        tone: Math.floor(groundSeededValue(seed, index * 2 + 1) * 3),
        edge,
      });
    }
  }
  return tiles;
}

export function generateGrassBlades(seed: string, tiles: readonly GroundTile[], toneCount: number) {
  const perimeter = tiles.filter((tile) => tile.edge);
  return Array.from({ length: 27 }, (_, index) => {
    const tile = perimeter[Math.floor(groundSeededValue(seed, 300 + index * 7) * perimeter.length)]!;
    const width = 0.055 + groundSeededValue(seed, 301 + index * 7) * 0.028;
    const height = 0.12 + groundSeededValue(seed, 302 + index * 7) * 0.15;
    const depth = width * 0.9;
    const rotation = groundSeededValue(seed, 303 + index * 7) * Math.PI / 2;
    // A rotated blade still fits entirely on its selected tile, including the raised edge tiles.
    const footprint = Math.hypot(width, depth) / 2;
    const xRange = GROUND_TILE_WIDTH / 2 - footprint - 0.03;
    const zRange = GROUND_TILE_DEPTH / 2 - footprint - 0.03;
    return {
      position: [
        tile.position[0] + (groundSeededValue(seed, 304 + index * 7) * 2 - 1) * xRange,
        tile.position[1] + GROUND_SURFACE_Y + height / 2 - 0.006,
        tile.position[2] + (groundSeededValue(seed, 305 + index * 7) * 2 - 1) * zRange,
      ] as TreePoint,
      scale: [width, height, depth] as TreePoint,
      rotation,
      tone: Math.floor(groundSeededValue(seed, 306 + index * 7) * toneCount),
    };
  });
}

export function generateGroundBlooms(seed: string, tiles: readonly GroundTile[], colorCount: number) {
  const border = tiles.filter((tile) => tile.edge);
  return Array.from({ length: 9 }, (_, index) => {
    const tile = border[Math.floor(groundSeededValue(seed, 700 + index * 5) * border.length)]!;
    const stemHeight = 0.12 + groundSeededValue(seed, 701 + index * 5) * 0.06;
    const size = 0.065 + groundSeededValue(seed, 702 + index * 5) * 0.025;
    const surfaceY = tile.position[1] + GROUND_SURFACE_Y;
    return {
      position: [
        tile.position[0] + (groundSeededValue(seed, 703 + index * 5) - 0.5) * 0.28,
        surfaceY + stemHeight,
        tile.position[2] + (groundSeededValue(seed, 704 + index * 5) - 0.5) * 0.26,
      ] as TreePoint,
      surfaceY,
      stemHeight,
      color: Math.floor(groundSeededValue(seed, 800 + index) * colorCount),
      size,
    };
  });
}
