import type { PlantPendingLeaf } from '@shared/myplant';
import type { TreePoint } from './tree3d/tree3d.types';

export interface PassiveLeafVisual {
  id: string;
  position: TreePoint;
  rotation: TreePoint;
  size: number;
  tone: 'leaf' | 'golden';
}

function stableHash(seed: string): number {
  let value = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    value = Math.imul(value ^ seed.charCodeAt(index), 16777619);
  }
  return value >>> 0;
}

function stableUnit(seed: string): number {
  return stableHash(seed) / 0x1_0000_0000;
}

export function buildPassiveLeaves(seed: string, pendingLeaves: PlantPendingLeaf[]): PassiveLeafVisual[] {
  return pendingLeaves.map((leaf) => {
    const salt = `${seed}:${leaf.id}`;
    const x = stableUnit(`${salt}:x`);
    const z = stableUnit(`${salt}:z`);
    const rotation = stableUnit(`${salt}:rotation`);
    const scale = stableUnit(`${salt}:scale`);
    return {
      id: leaf.id,
      position: [-1.48 + x * 2.96, 0.305, -0.82 + z * 1.64],
      rotation: [0.03, (rotation - 0.5) * 1.2, (rotation - 0.5) * 0.45],
      size: 0.075 + scale * 0.025,
      tone: leaf.tone === 'golden' ? 'golden' : 'leaf',
    };
  });
}
