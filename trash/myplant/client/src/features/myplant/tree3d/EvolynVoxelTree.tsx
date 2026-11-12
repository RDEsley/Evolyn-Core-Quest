import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { generatePlantTree } from './tree-generator';
import { VoxelCanopy } from './VoxelCanopy';
import { VoxelTrunk } from './VoxelTrunk';
import type { MyPlantWorldProps, TreeBranchSegment, TreePalette } from './tree3d.types';

const NO_BRANCHES: readonly TreeBranchSegment[] = [];

interface Props extends Pick<MyPlantWorldProps, 'species' | 'stage' | 'growthDay' | 'seed' | 'reaction' | 'waterProgress' | 'animated'> {
  palette: TreePalette;
  quality: 'low' | 'medium' | 'high';
}

export function EvolynVoxelTree({ species = 'sprout_01', stage, growthDay, seed = 'evolyn', reaction, waterProgress, animated, palette, quality }: Props) {
  const canopyRef = useRef<Group>(null);
  const model = useMemo(() => generatePlantTree(seed, growthDay, stage, species), [growthDay, seed, stage, species]);
  const sprouting = model.growth.day < 3;
  const stemColors = useMemo(() => sprouting ? [palette.leaves[1]] : palette.bark, [palette.bark, palette.leaves, sprouting]);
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
      <group scale={palette.treeVariant === 'ancient' ? [1.1, 1, 1.08] : [1, 1, 1]}>
        <VoxelTrunk trunk={model.trunk} branches={NO_BRANCHES} colors={stemColors} />
        {palette.treeVariant === 'ancient' && model.growth.day >= 9 ? (
          <>
            <mesh position={[0.12, 0.48, 0.015]} rotation={[0.1, 0.24, -0.18]} scale={[0.16, 0.1, 0.11]}>
              <dodecahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color={palette.treeAccent} flatShading roughness={0.92} />
            </mesh>
            <mesh position={[-0.1, 0.78, -0.025]} rotation={[0.08, -0.3, 0.2]} scale={[0.12, 0.08, 0.1]}>
              <dodecahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color={palette.bark[0]} flatShading roughness={0.92} />
            </mesh>
          </>
        ) : null}
      </group>
      <group ref={canopyRef} position={[0, pivot, 0]}>
        <group scale={palette.canopyVariant === 'broad' ? [1.08, 0.94, 1.08] : [1, 1, 1]}>
          <group position={[0, -pivot, 0]}>
            <VoxelTrunk trunk={NO_BRANCHES} branches={model.branches} colors={palette.bark} />
            <VoxelCanopy leaves={model.leaves} clusters={model.canopy} colors={palette.leaves} quality={quality} sprouting={sprouting} pine={species === 'glacial_pine_01'} blossoms={species === 'cherry_01' || species === 'jacaranda_01'} />
          </group>
        </group>
      </group>
    </group>
  );
}
