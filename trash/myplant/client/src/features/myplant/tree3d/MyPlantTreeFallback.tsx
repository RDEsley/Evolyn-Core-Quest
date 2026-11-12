import type { PlantAppearance, PlantStage } from '@shared/myplant';
import { GARDEN_ITEM_BY_ID, type GardenSpeciesKey } from '@shared/myplant-catalog';
import { GardenItemPreview } from '../GardenItemPreview';
import { resolvePlantPalette } from './tree-palette';

interface Props {
  species?: GardenSpeciesKey;
  growthDay?: number;
  stage: PlantStage;
  appearance?: PlantAppearance;
}

const CLUSTERS = [
  { x: 50, y: 28, size: 25 },
  { x: 38, y: 38, size: 24 },
  { x: 62, y: 39, size: 25 },
  { x: 30, y: 50, size: 24 },
  { x: 71, y: 50, size: 24 },
  { x: 44, y: 49, size: 22 },
  { x: 58, y: 56, size: 23 },
  { x: 37, y: 62, size: 22 },
  { x: 67, y: 63, size: 22 },
  { x: 51, y: 22, size: 21 },
  { x: 51, y: 67, size: 19 },
] as const;

const DAY_FOR_STAGE: Record<PlantStage, number> = { d0: 0, d1: 4, d2: 8, d3: 12, d4: 16, d5: 20, d6: 25, d7: 30 };

export function MyPlantTreeFallback({ species = 'sprout_01', growthDay, stage, appearance }: Props) {
  const day = Math.max(0, Math.min(30, growthDay ?? DAY_FOR_STAGE[stage]));
  const seedling = day < 3;
  const clusterCount = seedling ? 1 : Math.max(1, Math.min(CLUSTERS.length, 1 + Math.floor(day / 3)));
  const palette = resolvePlantPalette('default', appearance, species);
  const item = GARDEN_ITEM_BY_ID[species];
  if (!seedling && species !== 'sprout_01' && item) {
    return <div className="myplant-tree-fallback myplant-tree-fallback--species" data-growth-day={day} data-species={species} aria-hidden="true"><GardenItemPreview item={{ ...item, colors: [...palette.leaves] }} /></div>;
  }

  return (
    <div
      className={`myplant-tree-fallback${seedling ? ' myplant-tree-fallback--seedling' : ''}`}
      data-growth-day={day}
      data-tree-skin={appearance?.tree_skin_id}
      data-ground-skin={appearance?.ground_skin_id}
      data-leaf-skin={appearance?.leaf_skin_id}
      aria-hidden="true"
    >
      <span className="myplant-tree-fallback__haze" />
      <span className="myplant-tree-fallback__sun" />
      <span className="myplant-tree-fallback__trunk" />
      {!seedling ? <>
        <span className="myplant-tree-fallback__branch myplant-tree-fallback__branch--left" />
        <span className="myplant-tree-fallback__branch myplant-tree-fallback__branch--right" />
      </> : null}
      {seedling ? <>
        <span className="myplant-tree-fallback__sprout-leaf myplant-tree-fallback__sprout-leaf--left" />
        <span className="myplant-tree-fallback__sprout-leaf myplant-tree-fallback__sprout-leaf--right" />
      </> : null}
      {CLUSTERS.slice(0, clusterCount).map((cluster, index) => (
        <span
          key={index}
          className={`myplant-tree-fallback__crown myplant-tree-fallback__crown--${index % 4}${seedling ? ' myplant-tree-fallback__crown--seedling' : ''}`}
          style={seedling
            ? { left: '50%', top: '54%', width: '18%', height: '12%' }
            : { left: `${cluster.x}%`, top: `${cluster.y}%`, width: `${cluster.size}%`, height: `${cluster.size * 0.7}%` }}
        />
      ))}
      <span className="myplant-tree-fallback__island">
        <i /><i /><i /><i /><i />
      </span>
    </div>
  );
}
