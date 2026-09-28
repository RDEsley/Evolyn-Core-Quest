import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { generatePlantTree } from './tree-generator';
import { VoxelCanopy } from './VoxelCanopy';
import { VoxelTrunk } from './VoxelTrunk';
import type { MyPlantWorldProps, TreePalette } from './tree3d.types';

interface Props extends Pick<MyPlantWorldProps, 'stage' | 'growthDay' | 'seed' | 'reaction' | 'waterProgress' | 'animated'> {
  palette: TreePalette;
  quality: 'low' | 'medium' | 'high';
}

export function EvolynVoxelTree({ stage, growthDay, seed = 'evolyn', reaction, waterProgress, animated, palette, quality }: Props) {
  const canopyRef = useRef<Group>(null);
  const model = useMemo(() => generatePlantTree(seed, growthDay, stage), [growthDay, seed, stage]);
  const pivot = model.growth.height * 0.62;
  const previousGrowthDay = useRef(model.growth.day);
  const growthPulseAt = useRef<number | null>(null);

  useFrame(({ clock }) => {
    const canopy = canopyRef.current;
    if (!canopy) return;
    const time = clock.elapsedTime;
    if (model.growth.day > previousGrowthDay.current) {
      previousGrowthDay.current = model.growth.day;
      growthPulseAt.current = time;
    }
    const pulseAge = growthPulseAt.current === null ? Infinity : time - growthPulseAt.current;
    const growthPulse = animated && pulseAge < 0.8 ? 1 + Math.sin((pulseAge / 0.8) * Math.PI) * 0.035 : 1;
    const reactionStrength = reaction === 'happy' || reaction === 'complete_today' ? 0.022 : 0;
    const wateringStrength = waterProgress > 0 ? 0.045 * waterProgress : 0;
    canopy.scale.setScalar(growthPulse);
    canopy.rotation.z = animated ? Math.sin(time * 0.75) * 0.018 + Math.sin(time * 2.4) * (reactionStrength + wateringStrength) : 0;
    canopy.rotation.x = animated ? Math.cos(time * 0.48) * 0.012 : 0;
  });

  return (
    <group position={[0, 0.19, 0]} scale={model.growth.scale}>
      <VoxelTrunk trunk={model.trunk} branches={[]} colors={palette.bark} />
      <group ref={canopyRef} position={[0, pivot, 0]}>
        <group position={[0, -pivot, 0]}>
          <VoxelTrunk trunk={[]} branches={model.branches} colors={palette.bark} />
          <VoxelCanopy leaves={model.leaves} clusters={model.canopy} colors={palette.leaves} quality={quality} />
        </group>
      </group>
    </group>
  );
}
