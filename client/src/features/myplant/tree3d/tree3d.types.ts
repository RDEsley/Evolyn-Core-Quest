import type { GardenSpeciesKey } from '@shared/myplant-catalog';
import type { GardenTime, PlantAppearance, PlantExpression, PlantPendingLeaf, PlantStage } from '@shared/myplant';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';
import type { PlantPendingGift } from '@shared/myplant';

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
  environment?: string;
  groundDecoration?: string;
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

export interface MyPlantTreeAnchor {
  x: number;
  y: number;
}

export interface MyPlantWorldProps {
  species?: GardenSpeciesKey;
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
  pendingLeaves?: PlantPendingLeaf[];
  pendingGifts?: PlantPendingGift[];
  passiveBusy?: boolean;
  giftBusy?: boolean;
  rakeActive?: boolean;
  boostActive?: boolean;
  butterflyAvailable?: boolean;
  onCollectPassive?: (leafIds: string[], origins: LeafFlightSpawn[]) => void;
  onRakeFinished?: () => void;
  onRakeCursorChange?: (point: { x: number; y: number } | null) => void;
  onRakeSelectionChange?: (count: number) => void;
  onRakeTouch?: (origins: LeafFlightSpawn[]) => void;
  onRakeCancelled?: () => void;
  onCollectButterfly?: () => void;
  onCollectGift?: (giftId: string, origin: HTMLElement) => void;
  animated: boolean;
  cameraOffsetY?: number;
  cameraResetKey?: number;
  cameraFree?: boolean;
  onCaptureReady?: (capture: (() => Promise<string | null>) | null) => void;
  onTreeAnchorChange?: (anchor: MyPlantTreeAnchor | null) => void;
  onRendererReady?: () => void;
}
