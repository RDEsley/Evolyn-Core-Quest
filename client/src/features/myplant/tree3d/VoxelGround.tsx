import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Object3D } from 'three';
import type { GardenTime } from '@shared/myplant';
import type { TreePalette, TreePoint } from './tree3d.types';
import { generateGrassBlades, generateGroundBlooms, generateGroundTiles, GROUND_GRASS_HEIGHT, GROUND_SURFACE_Y, GROUND_TILE_DEPTH, GROUND_TILE_WIDTH, type GroundTile } from './ground-generator';

function TileInstances({ tiles, colors, geometrySize, yOffset }: {
  tiles: readonly GroundTile[];
  colors: readonly string[];
  geometrySize: readonly [number, number, number];
  yOffset: number;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const instance = new Object3D();
    tiles.forEach((tile, index) => {
      instance.position.set(tile.position[0], tile.position[1] + yOffset, tile.position[2]);
      instance.scale.set(1, 1, 1);
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
      mesh.setColorAt(index, new Color(colors[tile.tone % colors.length]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [colors, tiles, yOffset]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, tiles.length]} receiveShadow>
      <boxGeometry args={geometrySize} />
      <meshStandardMaterial color="#ffffff" flatShading roughness={1} />
    </instancedMesh>
  );
}

export const VoxelGround = memo(function VoxelGround({ seed, palette, treeHeight = 1, background = 'day' }: { seed: string; palette: TreePalette; treeHeight?: number; background?: GardenTime }) {
  const tiles = useMemo(() => generateGroundTiles(seed), [seed]);
  const grassTop = useMemo(() => tiles.map((tile) => ({ ...tile, position: [tile.position[0], GROUND_SURFACE_Y - GROUND_GRASS_HEIGHT / 2 + tile.position[1], tile.position[2]] as TreePoint })), [tiles]);
  const soilBlocks = useMemo(() => tiles.map((tile) => ({ ...tile, position: [tile.position[0], -0.075 + tile.position[1], tile.position[2]] as TreePoint })), [tiles]);
  const radius = Math.min(1.12, 0.24 + treeHeight * 0.2);
  const lowSun = background === 'morning' || background === 'sunset';
  const offset = background === 'morning' ? 0.12 : background === 'sunset' ? -0.12 : 0;

  return (
    <group>
      <TileInstances tiles={soilBlocks} colors={palette.soil} geometrySize={[0.57, 0.33, 0.55]} yOffset={0} />
      <TileInstances tiles={grassTop} colors={palette.grass} geometrySize={[GROUND_TILE_WIDTH, GROUND_GRASS_HEIGHT, GROUND_TILE_DEPTH]} yOffset={0} />
      {[1, 0.8, 0.6].map((softness, index) => (
        <mesh key={softness} position={[offset, GROUND_SURFACE_Y + 0.002 + index * 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[radius * softness * (lowSun ? 1.18 : 1), radius * softness * 0.75, 1]}>
          <circleGeometry args={[1, 40]} />
          <meshBasicMaterial color="#214c36" transparent opacity={background === 'night' ? 0.025 : 0.045} depthWrite={false} />
        </mesh>
      ))}
      <GrassVoxels seed={seed} palette={palette} tiles={tiles} />
      {palette.groundVariant === 'bloom' && palette.flowers ? <BloomFlowers seed={seed} colors={palette.flowers} stemColor={palette.leaves[1]} tiles={tiles} /> : null}
    </group>
  );
});

function BloomFlowers({ seed, colors, stemColor, tiles }: { seed: string; colors: readonly string[]; stemColor: string; tiles: readonly GroundTile[] }) {
  const meshRef = useRef<InstancedMesh>(null);
  const stemRef = useRef<InstancedMesh>(null);
  const blooms = useMemo(() => generateGroundBlooms(seed, tiles, colors.length), [colors.length, seed, tiles]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    const stems = stemRef.current;
    if (!mesh || !stems) return;
    const instance = new Object3D();
    blooms.forEach((bloom, index) => {
      instance.position.set(...bloom.position);
      instance.scale.set(bloom.size, bloom.size * 0.72, bloom.size);
      instance.rotation.y = index * 0.7;
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
      mesh.setColorAt(index, new Color(colors[bloom.color]));
      instance.position.set(bloom.position[0], bloom.surfaceY + bloom.stemHeight / 2 - 0.003, bloom.position[2]);
      instance.rotation.set(0, 0, 0);
      instance.scale.set(0.018, bloom.stemHeight + 0.006, 0.018);
      instance.updateMatrix();
      stems.setMatrixAt(index, instance.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    stems.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    stems.computeBoundingSphere();
  }, [blooms, colors]);

  return (
    <group>
      <instancedMesh ref={stemRef} args={[undefined, undefined, blooms.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={stemColor} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={meshRef} args={[undefined, undefined, blooms.length]}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#fff" flatShading roughness={0.7} />
      </instancedMesh>
    </group>
  );
}

function GrassVoxels({ seed, palette, tiles }: { seed: string; palette: TreePalette; tiles: readonly GroundTile[] }) {
  const meshRef = useRef<InstancedMesh>(null);
  const blades = useMemo(() => generateGrassBlades(seed, tiles, palette.grass.length), [palette.grass.length, seed, tiles]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const instance = new Object3D();
    blades.forEach((blade, index) => {
      instance.position.set(...blade.position);
      instance.scale.set(...blade.scale);
      instance.rotation.y = blade.rotation;
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
      mesh.setColorAt(index, new Color(palette.grass[blade.tone]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [blades, palette.grass]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, blades.length]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#ffffff" flatShading roughness={0.9} />
    </instancedMesh>
  );
}
