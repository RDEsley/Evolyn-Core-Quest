import { describe, expect, it } from 'vitest';
import { ExtrudeGeometry } from 'three';
import { createSeedlingLeafShape, SEEDLING_LEAF_EXTRUSION } from './seedling-leaf';

describe('folhas da muda', () => {
  it('builds broad, thin leaf blades with rounded curves and a stem attachment', () => {
    const shape = createSeedlingLeafShape();
    expect(shape.getPoints()[0].toArray()).toEqual([0, 0]);
    const geometry = new ExtrudeGeometry(shape, SEEDLING_LEAF_EXTRUSION);
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!;
    const length = bounds.max.x - bounds.min.x;
    const width = bounds.max.y - bounds.min.y;
    const thickness = bounds.max.z - bounds.min.z;
    expect(width / length).toBeGreaterThan(0.4);
    expect(width / length).toBeLessThan(0.8);
    expect(thickness / width).toBeLessThan(0.15);
    expect(Array.from(geometry.attributes.position.array).every(Number.isFinite)).toBe(true);
    geometry.dispose();
  });
});
