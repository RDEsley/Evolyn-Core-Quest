import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Object3D } from 'three';
import { useFrame } from '@react-three/fiber';
import type { TreePalette } from './tree3d.types';

function seededValue(seed: string, index: number) {
  let value = 2166136261;
  for (let cursor = 0; cursor < seed.length; cursor += 1) {
    value = Math.imul(value ^ seed.charCodeAt(cursor), 16777619);
  }
  value = Math.imul(value ^ index, 16777619);
  return (value >>> 0) / 4294967296;
}

export function AmbientTreeParticles({ seed, height, accent, animated }: {
  seed: string;
  height: number;
  accent: string;
  animated: boolean;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  const instance = useMemo(() => new Object3D(), []);
  const particles = useMemo(() => Array.from({ length: 5 }, (_, index) => ({
    angle: seededValue(seed, index) * Math.PI * 2,
    radius: 0.7 + seededValue(seed, index + 9) * 0.6,
    speed: 0.18 + seededValue(seed, index + 19) * 0.16,
    size: 0.035 + seededValue(seed, index + 29) * 0.035,
    phase: seededValue(seed, index + 39) * Math.PI * 2,
  })), [seed]);

  useLayoutEffect(() => {
    if (!meshRef.current) return;
    particles.forEach((_, index) => {
      meshRef.current?.setColorAt(index, new Color(index % 2 === 0 ? accent : '#e7f6b9'));
    });
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, [accent, animated, particles]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    particles.forEach((particle, index) => {
      const angle = particle.angle + clock.elapsedTime * particle.speed;
      const y = height * (0.46 + ((clock.elapsedTime * particle.speed * 0.16 + particle.phase) % 1) * 0.44);
      instance.position.set(Math.cos(angle) * particle.radius, y, Math.sin(angle) * particle.radius * 0.68);
      const visibility = animated ? 1 : 0;
      instance.scale.setScalar(particle.size * visibility);
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!animated) return null;
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, particles.length]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#ffffff" />
    </instancedMesh>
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
