import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, InstancedMesh, Object3D, Vector3, type Group } from 'three';
import {
  EMPTY_LEAF_BUCKETS,
  spotForSlot,
  syncLeafDropBuckets,
  visualSpritePlan,
} from '../visual-leaves';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';
import type { TreePalette, TreePoint } from './tree3d.types';

function stableHash(seed: string) {
  let value = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    value = Math.imul(value ^ seed.charCodeAt(index), 16777619);
  }
  return value >>> 0;
}

export function MyPlantBeeActor({
  seed,
  treeHeight,
  animated,
  pollenActive,
  onActivate,
}: {
  seed: string;
  treeHeight: number;
  animated: boolean;
  pollenActive: boolean;
  onActivate?: () => void;
}) {
  const groupRef = useRef<Group>(null);
  const phase = useMemo(() => (stableHash(seed) / 0xffffffff) * Math.PI * 2, [seed]);

  useFrame(({ clock }) => {
    const group = groupRef.current;
    if (!group) return;
    const time = animated ? clock.elapsedTime : 0;
    const angle = phase + time * 0.62;
    const x = Math.sin(angle) * 1.22;
    const z = Math.cos(angle * 0.72) * 0.78;
    group.position.set(x, treeHeight * 0.76 + (animated ? Math.sin(time * 1.7 + phase) * 0.12 : 0), z);
    group.rotation.y = Math.atan2(Math.cos(angle), -Math.sin(angle)) * 0.16;
    group.rotation.z = animated ? Math.sin(time * 1.4 + phase) * 0.08 : 0;
  });

  return (
    <group
      ref={groupRef}
      onClick={(event) => {
        event.stopPropagation();
        onActivate?.();
      }}
    >
      <mesh castShadow>
        <dodecahedronGeometry args={[0.075, 0]} />
        <meshStandardMaterial color="#f3c644" flatShading roughness={0.75} />
      </mesh>
      <mesh position={[0.065, -0.005, 0]} rotation={[0, 0, -0.08]}>
        <boxGeometry args={[0.08, 0.055, 0.07]} />
        <meshStandardMaterial color="#302c28" flatShading roughness={0.88} />
      </mesh>
      <mesh position={[-0.045, 0.045, 0.035]} rotation={[0.35, 0, -0.48]}>
        <boxGeometry args={[0.075, 0.018, 0.09]} />
        <meshBasicMaterial color="#fffbea" transparent opacity={0.72} depthWrite={false} />
      </mesh>
      <mesh position={[-0.045, 0.045, -0.035]} rotation={[-0.35, 0, -0.48]}>
        <boxGeometry args={[0.075, 0.018, 0.09]} />
        <meshBasicMaterial color="#fffbea" transparent opacity={0.72} depthWrite={false} />
      </mesh>
      {pollenActive ? <PollenTrail seed={seed} animated={animated} /> : null}
    </group>
  );
}

function PollenTrail({ seed, animated }: { seed: string; animated: boolean }) {
  const meshRef = useRef<InstancedMesh>(null);
  const instance = useMemo(() => new Object3D(), []);
  const particles = useMemo(() => Array.from({ length: 6 }, (_, index) => ({
    phase: ((stableHash(`${seed}:pollen:${index}`) % 1000) / 1000) * Math.PI * 2,
    speed: 0.7 + index * 0.035,
  })), [seed]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    particles.forEach((particle, index) => {
      const time = (animated ? clock.elapsedTime : 0) * particle.speed + particle.phase;
      instance.position.set(-0.2 - (time % 0.4), Math.sin(time * 1.8) * 0.055, Math.cos(time) * 0.08);
      instance.scale.setScalar(0.018 + (index % 3) * 0.004);
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, particles.length]}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#f7d86b" />
    </instancedMesh>
  );
}

export function MyPlantButterflyActor({
  seed,
  treeHeight,
  animated,
  available,
  accent,
  onCollect,
}: {
  seed: string;
  treeHeight: number;
  animated: boolean;
  available: boolean;
  accent: string;
  onCollect?: () => void;
}) {
  const groupRef = useRef<Group>(null);
  const phase = useMemo(() => (stableHash(`${seed}:butterfly`) / 0xffffffff) * Math.PI * 2, [seed]);

  useFrame(({ clock }) => {
    const group = groupRef.current;
    if (!group) return;
    const time = animated ? clock.elapsedTime : 0;
    const angle = phase + time * 0.42;
    group.position.set(
      Math.sin(angle) * 0.92,
      treeHeight * 0.68 + (animated ? Math.sin(time * 1.15 + phase) * 0.22 : 0),
      Math.cos(angle * 0.84) * 0.74,
    );
    group.rotation.y = Math.sin(angle) * 0.25;
    group.rotation.z = animated ? Math.sin(time * 1.8 + phase) * 0.12 : 0;
    group.visible = available;
  });

  if (!available) return null;
  return (
    <group
      ref={groupRef}
      onClick={(event) => {
        event.stopPropagation();
        onCollect?.();
      }}
    >
      <mesh>
        <sphereGeometry args={[0.38, 8, 8]} />
        <meshBasicMaterial transparent opacity={0} colorWrite={false} depthWrite={false} />
      </mesh>
      <mesh>
        <dodecahedronGeometry args={[0.035, 0]} />
        <meshStandardMaterial color="#433a56" flatShading roughness={0.8} />
      </mesh>
      <mesh position={[-0.07, 0.035, 0]} rotation={[0, 0, 0.15]} scale={[1, 1.18, 0.32]}>
        <icosahedronGeometry args={[0.075, 0]} />
        <meshStandardMaterial color={accent} flatShading roughness={0.72} />
      </mesh>
      <mesh position={[0.07, 0.035, 0]} rotation={[0, 0, -0.15]} scale={[1, 1.18, 0.32]}>
        <icosahedronGeometry args={[0.075, 0]} />
        <meshStandardMaterial color="#e4a6c6" flatShading roughness={0.72} />
      </mesh>
      <mesh position={[-0.055, -0.045, 0.005]} rotation={[0, 0, -0.2]} scale={[1, 0.78, 0.25]}>
        <icosahedronGeometry args={[0.047, 0]} />
        <meshStandardMaterial color="#d1e8b0" flatShading roughness={0.72} />
      </mesh>
      <mesh position={[0.055, -0.045, 0.005]} rotation={[0, 0, 0.2]} scale={[1, 0.78, 0.25]}>
        <icosahedronGeometry args={[0.047, 0]} />
        <meshStandardMaterial color="#f2c66c" flatShading roughness={0.72} />
      </mesh>
    </group>
  );
}

interface PassiveLeaf {
  id: string;
  position: TreePoint;
  rotation: TreePoint;
  size: number;
  tone: 'leaf' | 'golden';
}

function buildPassiveLeaves(seed: string, total: number, golden: number): PassiveLeaf[] {
  const buckets = syncLeafDropBuckets(total, EMPTY_LEAF_BUCKETS, undefined, golden);
  const plan = visualSpritePlan(buckets);
  const salt = stableHash(seed);
  const leaves: PassiveLeaf[] = [];
  for (let index = 0; index < plan.greenCount + plan.goldenCount; index += 1) {
    const isGolden = index >= plan.greenCount;
    const spot = spotForSlot(index, salt, 4, { golden: isGolden, preferPlatform: index % 3 === 0 });
    const x = ((spot.xPct - 50) / 50) * 1.72;
    const z = (20 - spot.yPct) * 0.045;
    leaves.push({
      id: `ground-leaf-${seed}-${index}`,
      position: [x, 0.28 + index * 0.002, z],
      rotation: [0.03, (spot.rotateDeg * Math.PI) / 180, (spot.rotateDeg * Math.PI) / 340],
      size: 0.09 * spot.scale,
      tone: isGolden ? 'golden' : 'leaf',
    });
  }
  return leaves;
}

export function PassiveLeafVoxels({
  seed,
  total,
  golden,
  busy,
  palette,
  onCollect,
  onRegisterCollect,
}: {
  seed: string;
  total: number;
  golden: number;
  busy: boolean;
  palette: TreePalette;
  onCollect?: (origins: LeafFlightSpawn[]) => void;
  onRegisterCollect?: (claim: (() => void) | null) => void;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  const claimedRef = useRef(false);
  const leaves = useMemo(() => buildPassiveLeaves(seed, total, golden), [golden, seed, total]);
  const { camera, gl } = useThree();

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const instance = new Object3D();
    leaves.forEach((leaf, index) => {
      instance.position.set(...leaf.position);
      instance.rotation.set(...leaf.rotation);
      instance.scale.set(leaf.size * 1.35, leaf.size * 0.32, leaf.size);
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
      mesh.setColorAt(index, new Color(leaf.tone === 'golden' ? palette.accent : palette.leaves[2]));
    });
    mesh.count = leaves.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [leaves, palette.accent, palette.leaves]);

  useEffect(() => {
    claimedRef.current = false;
  }, [total, golden]);

  const claimAll = useCallback(() => {
    if (busy || claimedRef.current || leaves.length === 0 || !onCollect) return;
    claimedRef.current = true;
    const bounds = gl.domElement.getBoundingClientRect();
    const origins = leaves.map((leaf) => {
      const screen = new Vector3(...leaf.position).project(camera);
      const size = Math.max(9, Math.round(leaf.size * bounds.width * 0.06));
      return {
        rect: {
          left: bounds.left + ((screen.x + 1) * bounds.width) / 2 - size / 2,
          top: bounds.top + ((1 - screen.y) * bounds.height) / 2 - size / 2,
          width: size,
          height: size,
        },
        tone: leaf.tone,
      } satisfies LeafFlightSpawn;
    });
    onCollect(origins);
  }, [busy, camera, gl, leaves, onCollect]);

  useEffect(() => {
    onRegisterCollect?.(claimAll);
    return () => onRegisterCollect?.(null);
  }, [claimAll, onRegisterCollect]);

  if (leaves.length === 0) return null;
  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, Math.max(1, leaves.length)]}
      onClick={(event) => {
        event.stopPropagation();
        claimAll();
      }}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#ffffff" flatShading roughness={0.72} />
    </instancedMesh>
  );
}
