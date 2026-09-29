import type { GardenTime, PlantAppearance, PlantExpression, PlantStage } from '@shared/myplant';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';

export type EvolynTreeTheme = 'default' | 'summer';
export type EvolynTreeQuality = 'auto' | 'low' | 'medium' | 'high';
export type TreePoint = readonly [number, number, number];

export interface TreePalette {
  leaves: readonly [string, string, string, string];
  bark: readonly [string, string, string];
  grass: readonly [string, string, string];
  soil: readonly [string, string, string];
  stone: string;
  accent: string;
  treeAccent: string;
  treeVariant: 'classic' | 'ancient';
  canopyVariant: 'balanced' | 'broad';
  flowers?: readonly string[];
  groundVariant?: 'meadow' | 'bloom';
}

export interface TreeBranchSegment {
  id: string;
  from: TreePoint;
  to: TreePoint;
  radius: number;
  tone: number;
}

export interface TreeCanopyCluster {
  id: string;
  center: TreePoint;
  radius: number;
  unlockDay: number;
}

export interface TreeLeafVoxel {
  id: string;
  position: TreePoint;
  size: number;
  rotation: TreePoint;
  tone: number;
}

export interface PlantTreeGrowth {
  day: number;
  phase: number;
  progress: number;
  height: number;
  scale: number;
  branchCount: number;
  canopyCount: number;
  leafCount: number;
}

export interface ProceduralTreeModel {
  growth: PlantTreeGrowth;
  trunk: TreeBranchSegment[];
  branches: TreeBranchSegment[];
  canopy: TreeCanopyCluster[];
  leaves: TreeLeafVoxel[];
}

export interface MyPlantWorldProps {
  stage: PlantStage;
  growthDay?: number;
  seed?: string;
  theme?: EvolynTreeTheme;
  appearance?: PlantAppearance;
  quality?: EvolynTreeQuality;
  background: GardenTime;
  reaction: PlantExpression;
  waterProgress: number;
  waterAmountMl: number;
  passiveTotal?: number;
  passiveGolden?: number;
  passiveBusy?: boolean;
  boostActive?: boolean;
  butterflyAvailable?: boolean;
  onCollectPassive?: (origins: LeafFlightSpawn[]) => void;
  onActivateBee?: () => void;
  onCollectButterfly?: () => void;
  animated: boolean;
  onCaptureReady?: (capture: (() => Promise<string | null>) | null) => void;
}
