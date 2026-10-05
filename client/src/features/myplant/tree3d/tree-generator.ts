import type { GardenSpeciesKey } from '@shared/myplant-catalog';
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
  { x: 0, y: 0.83, z: 0, radius: 0.48, unlockDay: 0 },
  { x: -0.48, y: 0.79, z: 0.12, radius: 0.55, unlockDay: 3 },
  { x: 0.49, y: 0.78, z: -0.04, radius: 0.55, unlockDay: 6 },
  { x: -0.88, y: 0.68, z: -0.1, radius: 0.59, unlockDay: 9 },
  { x: 0.84, y: 0.67, z: 0.08, radius: 0.6, unlockDay: 12 },
  { x: -0.28, y: 0.86, z: -0.56, radius: 0.54, unlockDay: 15 },
  { x: 0.33, y: 0.75, z: 0.5, radius: 0.56, unlockDay: 18 },
  { x: -0.52, y: 0.59, z: 0.36, radius: 0.54, unlockDay: 21 },
  { x: 0.53, y: 0.57, z: -0.4, radius: 0.56, unlockDay: 24 },
  { x: 0.04, y: 0.96, z: 0.02, radius: 0.46, unlockDay: 27 },
  { x: 0.05, y: 0.62, z: -0.03, radius: 0.49, unlockDay: 29 },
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

function makeTrunk(height: number, leanX: number, leanZ: number, progress: number, crown: TreeCanopyCluster): TreeBranchSegment[] {
  const segments: TreeBranchSegment[] = [];
  const sectionCount = 5;
  // O caule termina dentro da copa principal em todos os dias, inclusive na muda.
  const trunkEndRatio = crown.center[1] / height;
  for (let index = 0; index < sectionCount; index += 1) {
    const startRatio = (index / sectionCount) * trunkEndRatio;
    const endRatio = ((index + 1) / sectionCount) * trunkEndRatio;
    const [fromX, , fromZ] = trunkCenterAt(startRatio, leanX, leanZ);
    const [toX, , toZ] = trunkCenterAt(endRatio, leanX, leanZ);
    const radius = (0.024 + progress * 0.166) * TRUNK_SEGMENT_TAPER ** index;
    segments.push({
      id: `trunk-${index}`,
      from: [fromX, startRatio * height, fromZ],
      to: index === sectionCount - 1 ? crown.center : [toX, endRatio * height, toZ],
      radius,
      tone: index % 3,
    });
  }
  return segments;
}

function makeClusters(seed: string, height: number, day: number, leanX: number, leanZ: number): TreeCanopyCluster[] {
  const random = seededRandom(`${seed}:canopy`);
  const sprouting = day < 3;
  return CANOPY_LAYOUT.filter(({ unlockDay }) => unlockDay <= day).map((layout, index) => {
    const jitterX = (random() - 0.5) * height * 0.025;
    const jitterY = (random() - 0.5) * height * 0.018;
    const jitterZ = (random() - 0.5) * height * 0.025;
    const ratio = sprouting ? 0.54 : layout.y + jitterY / height;
    const trunkCenter = trunkCenterAt(ratio, leanX, leanZ);
    return {
      id: `canopy-${index}`,
      center: [
        layout.x * height * 0.25 + (index === 0 ? 0 : jitterX) + trunkCenter[0],
        ratio * height,
        layout.z * height * 0.25 + (index === 0 ? 0 : jitterZ) + trunkCenter[2],
      ],
      radius: sprouting ? height * 0.23 : height * layout.radius * 0.32,
      unlockDay: layout.unlockDay,
    };
  });
}

function makeBranches(clusters: TreeCanopyCluster[], height: number, leanX: number, leanZ: number, trunk: TreeBranchSegment[]) {
  const branches: TreeBranchSegment[] = [];
  clusters.slice(1).forEach((cluster, index) => {
    const [targetX, targetY, targetZ] = cluster.center;
    const trunkTip = trunk.at(-1)!;
    const originY = Math.min(trunkTip.to[1] - height * 0.035, Math.max(height * 0.28, targetY - cluster.radius * 0.6 - height * 0.045));
    const ratio = originY / height;
    const [originX, , originZ] = trunkCenterAt(ratio, leanX, leanZ);
    const from: TreePoint = [originX, originY, originZ];
    const middle: TreePoint = [
      originX + (targetX - originX) * 0.56,
      originY + Math.max(0.06, targetY - originY) * 0.54,
      originZ + (targetZ - originZ) * 0.56,
    ];
    const to: TreePoint = [targetX, targetY - cluster.radius * 0.12, targetZ];
    const parent = trunk.find((segment) => originY <= segment.to[1]) ?? trunkTip;
    const parentProgress = (originY - parent.from[1]) / (parent.to[1] - parent.from[1]);
    const parentRadius = parent.radius * (1 - parentProgress * (1 - TRUNK_SEGMENT_TAPER));
    const radius = parentRadius * 0.4;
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
      const verticalRatio = random() * 2 - 1;
      const radialDistance = Math.sqrt(1 - verticalRatio ** 2) * cluster.radius * 0.84;
      const vertical = verticalRatio * cluster.radius * 0.68;
      const size = Math.max(0.03, cluster.radius * (0.16 + random() * 0.1));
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

export function generatePlantTree(seed: string, growthDay: number | undefined, stage: PlantStage, species: GardenSpeciesKey = 'sprout_01'): ProceduralTreeModel {
  const growth = resolvePlantTreeGrowth(growthDay, stage);
  const random = seededRandom(`${seed}:trunk`);
  const leanStrength = 0.35 + growth.progress * 0.65;
  const leanX = (random() - 0.5) * (species === 'midnight_01' ? 0.5 : 0.18) * leanStrength;
  const leanZ = (random() - 0.5) * 0.16 * leanStrength;
  const canopy = makeClusters(seed, growth.height, growth.day, leanX, leanZ);
  if (growth.day >= 3) {
    const width = species === 'oak_01' ? 1.18 : species === 'cherry_01' ? 1.12 : species === 'jacaranda_01' ? 1.2 : species === 'glacial_pine_01' ? 0.48 : species === 'aurora_01' ? 0.88 : 1;
    for (const [index, cluster] of canopy.entries()) {
      const y = species === 'glacial_pine_01' ? growth.height * (0.96 - index * 0.038) : cluster.center[1];
      cluster.center = [cluster.center[0] * width, y, cluster.center[2] * width];
      cluster.radius *= species === 'oak_01' ? 1.12 : species === 'glacial_pine_01' ? 0.72 + index * 0.06 : species === 'cherry_01' ? 1.04 : 1;
    }
  }
  const trunk = makeTrunk(growth.height, leanX, leanZ, growth.progress, canopy[0]!);

  return {
    growth,
    trunk,
    branches: makeBranches(canopy, growth.height, leanX, leanZ, trunk),
    canopy,
    leaves: makeLeaves(seed, canopy, growth.progress),
  };
}
