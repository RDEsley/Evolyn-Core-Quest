import { GIFT_GROUND_POSITIONS } from './gift-ground-layout';
import { describe, expect, it } from 'vitest';
import { buildPassiveLeaves } from './pending-leaf-layout';

const leaves = [
  { id: 'leaf-01', tone: 'common' as const, created_at: '2026-09-29T10:00:00Z' },
  { id: 'leaf-02', tone: 'golden' as const, created_at: '2026-09-29T10:01:00Z' },
];

describe('buildPassiveLeaves', () => {
  it('renders exactly one stable visual for every server-owned leaf ID', () => {
    const first = buildPassiveLeaves('plant-seed', leaves);
    const second = buildPassiveLeaves('plant-seed', [...leaves].reverse());
    const secondById = new Map(second.map((leaf) => [leaf.id, leaf]));
    expect(first).toHaveLength(leaves.length);
    expect(first.map((leaf) => leaf.id)).toEqual(['leaf-01', 'leaf-02']);
    for (const leaf of first) expect(leaf).toEqual(secondById.get(leaf.id));
    expect(first[0]?.tone).toBe('leaf');
    expect(first[1]?.tone).toBe('golden');
  });

  it('keeps independent IDs at independent positions across reloads', () => {
    const first = buildPassiveLeaves('plant-seed', leaves);
    const reloaded = buildPassiveLeaves('plant-seed', leaves);
    expect(reloaded).toEqual(first);
    expect(first[0]?.position).not.toEqual(first[1]?.position);
  });

  it('keeps the 100-leaf pending cap at one instance per server ID', () => {
    const hundred = Array.from({ length: 100 }, (_, index) => ({
      id: `leaf-${index}`,
      tone: index === 0 ? 'golden' as const : 'common' as const,
      created_at: `2026-09-29T10:${String(index % 60).padStart(2, '0')}:00Z`,
    }));
    const visuals = buildPassiveLeaves('plant-seed', hundred);
    expect(visuals).toHaveLength(100);
    expect(new Set(visuals.map((leaf) => leaf.id)).size).toBe(100);
    expect(visuals.filter((leaf) => leaf.tone === 'golden')).toHaveLength(1);
  });

  it.each([1, 5, 20, 50, 100])('places %i leaves on the terrain away from trunk and gift', (count) => {
    const batch = Array.from({ length: count }, (_, index) => ({
      id: `pending-${index}`,
      tone: index % 9 === 0 ? 'golden' as const : 'common' as const,
      created_at: '2026-09-29T10:00:00Z',
    }));
    const visuals = buildPassiveLeaves('garden-seed', batch);
    expect(visuals).toHaveLength(count);
    for (const { position: [x, , z] } of visuals) {
      expect(Math.abs(x)).toBeLessThan(1.59);
      expect(Math.abs(z)).toBeLessThan(0.88);
      expect(Math.hypot(x, z)).toBeGreaterThan(0.33);
      for (const point of GIFT_GROUND_POSITIONS) expect(Math.hypot(x - point[0], z - point[2])).toBeGreaterThanOrEqual(0.30);
    }
    if (count >= 20) {
      const xs = visuals.map(({ position }) => position[0]);
      const zs = visuals.map(({ position }) => position[2]);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1.5);
      expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(0.6);
    }
  });
});
