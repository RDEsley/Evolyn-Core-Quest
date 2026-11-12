import { GIFT_GROUND_POSITIONS } from './gift-ground-layout';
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

function seededRandom(seed: string) {
  let state = stableHash(seed) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x1_0000_0000;
  };
}

export function buildPassiveLeaves(seed: string, pendingLeaves: PlantPendingLeaf[]): PassiveLeafVisual[] {
  const placed: Array<{ x: number; z: number }> = [];
  const minDistance = pendingLeaves.length > 65 ? 0.12 : pendingLeaves.length > 25 ? 0.16 : 0.21;
  const byId = new Map<string, PassiveLeafVisual>();
  for (const leaf of [...pendingLeaves].sort((a, b) => a.id.localeCompare(b.id))) {
    const random = seededRandom(`${seed}:${leaf.id}`);
    let chosen: { x: number; z: number } | null = null;
    let bestClearance = -1;
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 0.31 + Math.pow(random(), 0.72) * 1.45;
      const candidate = { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius * 0.53 };
      if (Math.abs(candidate.x) > 1.58 || Math.abs(candidate.z) > 0.87) continue;
      if (Math.hypot(candidate.x, candidate.z) < 0.34) continue;
      if (GIFT_GROUND_POSITIONS.some(point => Math.hypot(candidate.x - point[0], candidate.z - point[2]) < 0.30)) continue;
      const clearance = placed.reduce((nearest, point) => Math.min(nearest, Math.hypot(candidate.x - point.x, candidate.z - point.z)), Infinity);
      if (clearance > bestClearance) {
        chosen = candidate;
        bestClearance = clearance;
      }
      if (clearance >= minDistance) break;
    }
    const position = chosen ?? { x: -0.8 + random() * 1.6, z: -0.55 + random() * 1.1 };
    placed.push(position);
    const rotation = random();
    byId.set(leaf.id, {
      id: leaf.id,
      position: [position.x, 0.305, position.z],
      rotation: [0.03, (rotation - 0.5) * 1.2, (rotation - 0.5) * 0.45],
      size: 0.075 + random() * 0.025,
      tone: leaf.tone === 'golden' ? 'golden' : 'leaf',
    });
  }
  return pendingLeaves.map((leaf) => byId.get(leaf.id)!);
}
