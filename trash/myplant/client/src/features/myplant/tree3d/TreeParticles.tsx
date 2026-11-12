import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Object3D, type Group } from 'three';
import { useFrame } from '@react-three/fiber';
import type { TreePalette } from './tree3d.types';
import { GardenGlow, type GardenGlowPoint } from './GardenGlow';

function seededValue(seed: string, index: number) {
  let value = 2166136261;
  for (let cursor = 0; cursor < seed.length; cursor += 1) {
    value = Math.imul(value ^ seed.charCodeAt(cursor), 16777619);
  }
  value = Math.imul(value ^ index, 16777619);
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

export function GardenFireflies({ seed, height, animated }: {
  seed: string;
  height: number;
  animated: boolean;
}) {
  const particles = useMemo(() => Array.from({ length: 6 }, (_, index): GardenGlowPoint => {
    const angle = seededValue(seed, index) * Math.PI * 2;
    const radius = 0.6 + seededValue(seed, index + 9) * 0.8;
    return {
      id: `firefly-${index}`,
      position: [Math.cos(angle) * radius, 0.5 + Math.max(0.7, height * 0.7) * seededValue(seed, index + 19), Math.sin(angle) * radius * 0.65],
      size: 0.19 + seededValue(seed, index + 29) * 0.09,
      phase: seededValue(seed, index + 39) * Math.PI * 2,
    };
  }), [height, seed]);
  return <GardenGlow points={particles} animated={animated} floating />;
}

/** Duas silhuetas distantes; o voo tem intervalos para não disputar atenção com a árvore. */
export function GardenBirds({ seed, height, animated, sunset }: {
  seed: string; height: number; animated: boolean; sunset: boolean;
}) {
  const groupRef = useRef<Group>(null);
  const wingsRef = useRef<Group>(null);
  const phase = useMemo(() => seededValue(seed, 83) * 26, [seed]);
  useFrame(({ clock }) => {
    const group = groupRef.current;
    if (!group) return;
    const cycle = animated ? (clock.elapsedTime + phase) % 32 : 7;
    group.visible = cycle < 14;
    group.position.set(-2.6 + cycle * 0.38, Math.max(1.55, height * 0.85) + Math.sin(cycle * 0.35) * 0.16, -2.5);
    if (wingsRef.current) wingsRef.current.scale.y = animated ? 0.65 + Math.sin(cycle * 4.8) * 0.25 : 0.75;
  });
  return (
    <group ref={groupRef}>
      <group ref={wingsRef}>
        {[0, 1].map((index) => (
          <group key={index} position={[index * -0.34, index * 0.13, index * -0.12]} scale={index ? 0.8 : 1}>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * 0.075, 0.038, 0]} rotation={[0, 0, side * 0.48]} scale={[0.09, 0.018, 0.025]}>
                <sphereGeometry args={[1, 8, 4]} />
                <meshBasicMaterial color={sunset ? '#795f58' : '#577974'} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
}

export function WateringParticles({ progress, amountMl, treeHeight, animated }: {
  progress: number;
  amountMl: number;
  treeHeight: number;
  animated: boolean;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  const instance = useMemo(() => new Object3D(), []);
  const dropCount = Math.max(2, Math.min(8, Math.ceil(amountMl / 72)));
  const phases = useMemo(() => Array.from({ length: dropCount }, (_, index) => index / dropCount), [dropCount]);
  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const active = progress > 0;
    mesh.visible = active;
    if (!active) return;
    phases.forEach((phase, index) => {
      const fall = (phase + (animated ? clock.elapsedTime : 0) * (0.48 + amountMl / 2200)) % 1;
      instance.position.set(
        Math.sin(fall * 4 + index) * 0.26,
        treeHeight + 0.35 - fall * (treeHeight + 0.12),
        Math.cos(fall * 3 + index) * 0.2,
      );
      const size = (0.045 + Math.min(0.035, amountMl / 12000)) * Math.max(0.5, progress);
      instance.scale.set(size * 0.74, size * 1.5, size * 0.74);
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, dropCount]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#81dced" />
    </instancedMesh>
  );
}

export function FloatingLeafVoxels({ seed, palette, height, animated }: {
  seed: string;
  palette: TreePalette;
  height: number;
  animated: boolean;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  const instance = useMemo(() => new Object3D(), []);
  const leaves = useMemo(() => Array.from({ length: 4 }, (_, index) => ({
    phase: seededValue(seed, index + 60) * Math.PI * 2,
    side: index % 2 === 0 ? -1 : 1,
    speed: 0.13 + seededValue(seed, index + 75) * 0.1,
  })), [seed]);

  useLayoutEffect(() => {
    if (!meshRef.current) return;
    leaves.forEach((_, index) => meshRef.current?.setColorAt(index, new Color(palette.leaves[index % palette.leaves.length])));
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, [animated, leaves, palette.leaves]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    leaves.forEach((leaf, index) => {
      const time = clock.elapsedTime * leaf.speed + leaf.phase;
      instance.position.set(leaf.side * (1.05 + Math.sin(time) * 0.42), height * (0.24 + ((time % (Math.PI * 2)) / (Math.PI * 2)) * 0.5), Math.cos(time) * 0.78);
      instance.rotation.set(time, time * 0.45, time * 0.7);
      instance.scale.setScalar(animated ? 0.055 : 0);
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!animated) return null;
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, leaves.length]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#ffffff" />
    </instancedMesh>
  );
}
