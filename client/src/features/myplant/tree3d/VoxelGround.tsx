import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Object3D } from 'three';
import type { GardenTime } from '@shared/myplant';
import type { TreePalette, TreePoint } from './tree3d.types';

interface GroundTile {
  position: TreePoint;
  tone: number;
  edge: boolean;
}

function makeGround(seed: string) {
  let state = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    state = Math.imul(state ^ seed.charCodeAt(index), 16777619);
  }
  const tiles: GroundTile[] = [];
  const randomTone = () => {
    state += 0x6d2b79f5;
    return (Math.imul(state ^ (state >>> 15), state | 1) >>> 0) % 3;
  };
  for (let z = -2; z <= 2; z += 1) {
    for (let x = -3; x <= 3; x += 1) {
      if (Math.abs(x) === 3 && Math.abs(z) === 2) continue;
      const edge = Math.abs(x) === 3 || Math.abs(z) === 2;
      tiles.push({
        position: [x * 0.58, edge && randomTone() === 0 ? 0.035 : 0, z * 0.56],
        tone: randomTone(),
        edge,
      });
    }
  }
  return tiles;
}

function seededValue(seed: string, index: number) {
  let state = 2166136261;
  for (let cursor = 0; cursor < seed.length; cursor += 1) {
    state = Math.imul(state ^ seed.charCodeAt(cursor), 16777619);
  }
  state = Math.imul(state ^ index, 16777619);
  state += 0x6d2b79f5;
  return (Math.imul(state ^ (state >>> 15), state | 1) >>> 0) / 4294967296;
}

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
  }, [colors, tiles, yOffset]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, tiles.length]} receiveShadow>
      <boxGeometry args={geometrySize} />
      <meshStandardMaterial color="#ffffff" flatShading roughness={1} />
    </instancedMesh>
  );
}

export function VoxelGround({ seed, palette, treeHeight = 1, background = 'day' }: { seed: string; palette: TreePalette; treeHeight?: number; background?: GardenTime }) {
  const tiles = useMemo(() => makeGround(seed), [seed]);
  const grassTop = useMemo(() => tiles.map((tile) => ({ ...tile, position: [tile.position[0], 0.12 + tile.position[1], tile.position[2]] as TreePoint })), [tiles]);
  const soilBlocks = useMemo(() => tiles.map((tile) => ({ ...tile, position: [tile.position[0], -0.075 + tile.position[1], tile.position[2]] as TreePoint })), [tiles]);
  const radius = Math.min(1.12, 0.24 + treeHeight * 0.2);
  const lowSun = background === 'morning' || background === 'sunset';
  const offset = background === 'morning' ? 0.12 : background === 'sunset' ? -0.12 : 0;

  return (
    <group>
      <TileInstances tiles={soilBlocks} colors={palette.soil} geometrySize={[0.57, 0.33, 0.55]} yOffset={0} />
      <TileInstances tiles={grassTop} colors={palette.grass} geometrySize={[0.575, 0.13, 0.555]} yOffset={0} />
      {[1, 0.8, 0.6].map((softness, index) => (
        <mesh key={softness} position={[offset, 0.226 + index * 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[radius * softness * (lowSun ? 1.18 : 1), radius * softness * 0.75, 1]}>
          <circleGeometry args={[1, 40]} />
          <meshBasicMaterial color="#214c36" transparent opacity={background === 'night' ? 0.025 : 0.045} depthWrite={false} />
        </mesh>
      ))}
      <GrassVoxels seed={seed} palette={palette} />
      {palette.groundVariant === 'bloom' && palette.flowers ? <BloomFlowers seed={seed} colors={palette.flowers} /> : null}
    </group>
  );
}

function BloomFlowers({ seed, colors }: { seed: string; colors: readonly string[] }) {
  const meshRef = useRef<InstancedMesh>(null);
  const blooms = useMemo(() => Array.from({ length: 9 }, (_, index) => {
    const angle = seededValue(seed, 150 + index * 3) * Math.PI * 2;
    const radius = 1.28 + seededValue(seed, 151 + index * 3) * 0.25;
    return {
      position: [Math.cos(angle) * radius, 0.31 + seededValue(seed, 152 + index * 3) * 0.05, Math.sin(angle) * radius * 0.72] as TreePoint,
      color: Math.floor(seededValue(seed, index + 190) * colors.length),
      size: 0.065 + seededValue(seed, index + 210) * 0.025,
    };
  }), [colors.length, seed]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const instance = new Object3D();
    blooms.forEach((bloom, index) => {
      instance.position.set(...bloom.position);
      instance.scale.set(bloom.size, bloom.size * 0.72, bloom.size);
      instance.rotation.y = index * 0.7;
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
      mesh.setColorAt(index, new Color(colors[bloom.color]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [blooms, colors]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, blooms.length]}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#fff" flatShading roughness={0.7} />
    </instancedMesh>
  );
}

function GrassVoxels({ seed, palette }: { seed: string; palette: TreePalette }) {
  const meshRef = useRef<InstancedMesh>(null);
  const blades = useMemo(() => {
    return Array.from({ length: 27 }, (_, index) => {
      const side = index % 4;
      const along = seededValue(seed, index * 6) * 3.1 - 1.55;
      const edge = side < 2 ? 1 : 0.9;
      const x = side < 2 ? Math.sign(side === 0 ? -1 : 1) * edge * (1.32 + seededValue(seed, index * 6 + 1) * 0.33) : along;
      const z = side >= 2 ? Math.sign(side === 2 ? -1 : 1) * edge * (0.86 + seededValue(seed, index * 6 + 2) * 0.3) : along * 0.72;
      const heightOffset = seededValue(seed, index * 6 + 3) * 0.08;
      const tone = Math.floor(seededValue(seed, index * 6 + 4) * palette.grass.length);
      const scale = 0.65 + seededValue(seed, index * 6 + 5) * 0.65;
      return { position: [x, 0.26 + heightOffset, z] as TreePoint, tone, scale };
    });
  }, [palette.grass.length, seed]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const instance = new Object3D();
    blades.forEach((blade, index) => {
      instance.position.set(...blade.position);
      instance.scale.set(0.07, 0.2 * blade.scale, 0.075);
      instance.rotation.y = (index % 4) * 0.6;
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
      mesh.setColorAt(index, new Color(palette.grass[blade.tone]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [blades, palette.grass]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, blades.length]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#ffffff" flatShading roughness={0.9} />
    </instancedMesh>
  );
}
