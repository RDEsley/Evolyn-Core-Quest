import { resolvePlantTreeGrowth } from './tree-growth-model';
import type {
  ProceduralTreeModel,
  TreeBranchSegment,
  TreeCanopyCluster,
  TreeLeafVoxel,
  TreePoint,
} from './tree3d.types';
import type { PlantStage } from '@shared/myplant';

const CANOPY_LAYOUT = [
  { x: 0, y: 0.82, z: 0, radius: 0.29, unlockDay: 0 },
  { x: -0.49, y: 0.82, z: 0.12, radius: 0.4, unlockDay: 3 },
  { x: 0.53, y: 0.82, z: -0.04, radius: 0.42, unlockDay: 6 },
  { x: -0.94, y: 0.69, z: -0.1, radius: 0.44, unlockDay: 9 },
  { x: 0.95, y: 0.68, z: 0.08, radius: 0.44, unlockDay: 12 },
  { x: -0.33, y: 0.76, z: -0.57, radius: 0.4, unlockDay: 15 },
  { x: 0.39, y: 0.74, z: 0.56, radius: 0.4, unlockDay: 18 },
  { x: -0.61, y: 0.56, z: 0.43, radius: 0.4, unlockDay: 21 },
  { x: 0.62, y: 0.56, z: -0.43, radius: 0.41, unlockDay: 24 },
  { x: 0.04, y: 1.12, z: 0.31, radius: 0.36, unlockDay: 27 },
  { x: 0.05, y: 0.49, z: -0.04, radius: 0.34, unlockDay: 29 },
] as const;

export const TRUNK_SEGMENT_TAPER = 0.82;

function seededRandom(seed: string) {
  let state = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    state ^= seed.charCodeAt(index);
    state = Math.imul(state, 16777619);
  }
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function trunkCenterAt(heightRatio: number, leanX: number, leanZ: number): TreePoint {
  const curve = Math.sin(heightRatio * Math.PI * 0.82);
  return [leanX * curve, heightRatio, leanZ * curve];
}

function makeTrunk(height: number, leanX: number, leanZ: number, progress: number): TreeBranchSegment[] {
  const segments: TreeBranchSegment[] = [];
  const sectionCount = 5;
  // Earlier crowns sit lower; stop the trunk inside their center cluster so no bare tip pokes through.
  const trunkEndRatio = progress >= 0.9 ? 1.02 : 0.86;
  for (let index = 0; index < sectionCount; index += 1) {
    const startRatio = (index / sectionCount) * trunkEndRatio;
    const endRatio = ((index + 1) / sectionCount) * trunkEndRatio;
    const [fromX, , fromZ] = trunkCenterAt(startRatio, leanX, leanZ);
    const [toX, , toZ] = trunkCenterAt(endRatio, leanX, leanZ);
    const radius = (0.036 + progress * 0.154) * TRUNK_SEGMENT_TAPER ** index;
    segments.push({
      id: `trunk-${index}`,
      from: [fromX, startRatio * height, fromZ],
      to: [toX, endRatio * height, toZ],
      radius,
      tone: index % 3,
    });
  }
  return segments;
}

function makeClusters(seed: string, height: number, day: number, leanX: number, leanZ: number): TreeCanopyCluster[] {
  const random = seededRandom(`${seed}:canopy`);
  return CANOPY_LAYOUT.filter(({ unlockDay }) => unlockDay <= day).map((layout, index) => {
    const jitterX = (random() - 0.5) * height * 0.045;
    const jitterY = (random() - 0.5) * height * 0.035;
    const jitterZ = (random() - 0.5) * height * 0.045;
    const trunkCenter = trunkCenterAt(layout.y, leanX, leanZ);
    return {
      id: `canopy-${index}`,
      center: [
        layout.x * height * 0.35 + jitterX + (index === 0 ? trunkCenter[0] : 0),
        layout.y * height + jitterY,
        layout.z * height * 0.34 + jitterZ + (index === 0 ? trunkCenter[2] : 0),
      ],
      radius: Math.max(0.115, height * layout.radius * 0.245),
      unlockDay: layout.unlockDay,
    };
  });
}

function makeBranches(clusters: TreeCanopyCluster[], height: number, leanX: number, leanZ: number) {
  const branches: TreeBranchSegment[] = [];
  clusters.slice(1).forEach((cluster, index) => {
    const [targetX, targetY, targetZ] = cluster.center;
    const originY = Math.max(height * 0.28, targetY - cluster.radius * 0.42 - height * 0.065);
    const ratio = originY / height;
    const [originX, , originZ] = trunkCenterAt(ratio, leanX, leanZ);
    const from: TreePoint = [originX, originY, originZ];
    const middle: TreePoint = [
      originX + (targetX - originX) * 0.56,
      originY + Math.max(0.06, targetY - originY) * 0.54,
      originZ + (targetZ - originZ) * 0.56,
    ];
    const to: TreePoint = [targetX * 0.86, targetY - cluster.radius * 0.18, targetZ * 0.86];
    const radius = Math.max(0.035, (0.05 + (height / 4.55) * 0.055) * (1 - index * 0.055));
    branches.push({ id: `branch-${index}-a`, from, to: middle, radius, tone: index % 3 });
    branches.push({ id: `branch-${index}-b`, from: middle, to, radius: radius * 0.72, tone: (index + 1) % 3 });
  });
  return branches;
}

function makeLeaves(seed: string, clusters: TreeCanopyCluster[], progress: number) {
  const perCluster = Math.round(5 + progress * 5);
  const leaves: TreeLeafVoxel[] = [];
  for (const cluster of clusters) {
    const random = seededRandom(`${seed}:${cluster.id}:voxels`);
    for (let index = 0; index < perCluster; index += 1) {
      const angle = random() * Math.PI * 2;
      const radialDistance = Math.sqrt(random()) * cluster.radius;
      const vertical = (random() * 2 - 1) * cluster.radius * 0.78;
      const size = Math.max(0.04, cluster.radius * (0.23 + random() * 0.13));
      leaves.push({
        id: `${cluster.id}-leaf-${index}`,
        position: [
          cluster.center[0] + Math.cos(angle) * radialDistance,
          cluster.center[1] + vertical,
          cluster.center[2] + Math.sin(angle) * radialDistance,
        ] as TreePoint,
        size,
        rotation: [Math.round(random() * 3) * 0.12, Math.round(random() * 3) * 0.12, Math.round(random() * 3) * 0.12] as TreePoint,
        tone: Math.min(3, Math.floor(random() * 4)),
      });
    }
  }
  return leaves;
}

export function generatePlantTree(seed: string, growthDay: number | undefined, stage: PlantStage): ProceduralTreeModel {
  const growth = resolvePlantTreeGrowth(growthDay, stage);
  const random = seededRandom(`${seed}:trunk`);
  const leanStrength = 0.35 + growth.progress * 0.65;
  const leanX = (random() - 0.5) * 0.18 * leanStrength;
  const leanZ = (random() - 0.5) * 0.16 * leanStrength;
  const canopy = makeClusters(seed, growth.height, growth.day, leanX, leanZ);

  return {
    growth,
    trunk: makeTrunk(growth.height, leanX, leanZ, growth.progress),
    branches: makeBranches(canopy, growth.height, leanX, leanZ),
    canopy,
    leaves: makeLeaves(seed, canopy, growth.progress),
  };
}
