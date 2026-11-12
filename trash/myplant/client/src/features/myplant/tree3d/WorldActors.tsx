import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Color, InstancedMesh, Object3D, Vector3, type Group } from 'three';
import type { PlantPendingLeaf } from '@shared/myplant';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';
import type { TreePalette } from './tree3d.types';
import { isBeeActorVisible, stepBeeRevealProgress } from '../bee-boost';
import { projectNdcToScreen } from './screen-projection';
import { findLeavesTouchedBySweep } from '../rake-collision';
import { buildPassiveLeaves } from '../pending-leaf-layout';
import { GardenGlow, type GardenGlowPoint } from './GardenGlow';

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
}: {
  seed: string;
  treeHeight: number;
  animated: boolean;
  pollenActive: boolean;
}) {
  const groupRef = useRef<Group>(null);
  const revealProgress = useRef(0);
  const phase = useMemo(() => (stableHash(seed) / 0xffffffff) * Math.PI * 2, [seed]);

  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    if (!group) return;
    revealProgress.current = stepBeeRevealProgress(revealProgress.current, pollenActive, delta, animated);
    group.visible = isBeeActorVisible(revealProgress.current);
    group.scale.setScalar(revealProgress.current);
    if (!group.visible) return;
    const time = animated ? clock.elapsedTime : 0;
    const angle = phase + time * 0.62;
    const x = Math.sin(angle) * 1.22;
    const z = Math.cos(angle * 0.72) * 0.78;
    group.position.set(x, treeHeight * 0.76 + (animated ? Math.sin(time * 1.7 + phase) * 0.12 : 0), z);
    group.rotation.y = Math.atan2(Math.cos(angle), -Math.sin(angle)) * 0.16;
    group.rotation.z = animated ? Math.sin(time * 1.4 + phase) * 0.08 : 0;
  });

  return (
    <group ref={groupRef} visible={false}>
      <mesh scale={1.7}>
        <sphereGeometry args={[0.075, 8, 6]} />
        <meshBasicMaterial color="#ffe184" transparent opacity={0.22} depthWrite={false} />
      </mesh>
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
      {pollenActive ? <FallingPollen seed={seed} animated={animated} /> : null}
    </group>
  );
}

function FallingPollen({ seed, animated }: { seed: string; animated: boolean }) {
  const meshRef = useRef<InstancedMesh>(null);
  const instance = useMemo(() => new Object3D(), []);
  const particles = useMemo(() => Array.from({ length: 6 }, (_, index) => ({
    phase: (stableHash(`${seed}:pollen:${index}`) % 1000) / 1000,
    speed: 0.7 + index * 0.035,
  })), [seed]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    particles.forEach((particle, index) => {
      const time = (animated ? clock.elapsedTime : 0) * particle.speed + particle.phase;
      const fall = time % 1;
      instance.position.set(Math.sin(time * 3 + index) * 0.07, -0.07 - fall * 0.48, Math.cos(time * 2 + index) * 0.06);
      instance.scale.setScalar((0.016 + (index % 3) * 0.003) * Math.sin(fall * Math.PI));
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
  onScreenPositionChange,
}: {
  seed: string;
  treeHeight: number;
  animated: boolean;
  onScreenPositionChange?: (point: { x: number; y: number } | null) => void;
}) {
  const groupRef = useRef<Group>(null);
  const projected = useMemo(() => new Vector3(), []);
  const phase = useMemo(() => (stableHash(`${seed}:butterfly`) / 0xffffffff) * Math.PI * 2, [seed]);

  useEffect(() => () => onScreenPositionChange?.(null), [onScreenPositionChange]);

  useFrame(({ clock, camera, size }) => {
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
    group.updateWorldMatrix(true, false);
    group.getWorldPosition(projected).project(camera);
    onScreenPositionChange?.(projectNdcToScreen(projected, size));
  });

  return <group ref={groupRef} />;
}

export function MyPlantGiftActor({
  giftId, position, onScreenPositionChange,
}: {
  giftId: string;
  position: readonly [number, number, number];
  onScreenPositionChange?: (giftId: string, point: { x: number; y: number } | null) => void;
}) {
  const groupRef = useRef<Group>(null);
  const projected = useMemo(() => new Vector3(), []);
  const anchorOffset = useMemo(() => new Vector3(0, 0.34, 0), []);
  const lastPosition = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => () => {
    lastPosition.current = null;
    onScreenPositionChange?.(giftId, null);
  }, [giftId, onScreenPositionChange]);

  useFrame(({ camera, size }) => {
    const group = groupRef.current;
    if (!group) return;
    group.updateWorldMatrix(true, false);
    group.getWorldPosition(projected).add(anchorOffset).project(camera);
    const position = projectNdcToScreen(projected, size);
    if (!position) {
      if (lastPosition.current) {
        lastPosition.current = null;
        onScreenPositionChange?.(giftId, null);
      }
      return;
    }
    const previous = lastPosition.current;
    if (!previous || Math.abs(position.x - previous.x) > 1.5 || Math.abs(position.y - previous.y) > 1.5) {
      lastPosition.current = position;
      onScreenPositionChange?.(giftId, position);
    }
  });

  return (
    <group ref={groupRef} position={position} rotation={[0, -0.22, 0]}>
      <mesh position={[0, 0.16, 0]} castShadow>
        <boxGeometry args={[0.32, 0.28, 0.29]} />
        <meshStandardMaterial color="#f4d982" flatShading roughness={0.76} />
      </mesh>
      <mesh position={[0, 0.31, 0]} castShadow>
        <boxGeometry args={[0.37, 0.08, 0.34]} />
        <meshStandardMaterial color="#e7b847" flatShading roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.17, 0.151]}>
        <boxGeometry args={[0.065, 0.29, 0.012]} />
        <meshStandardMaterial color="#f7f0cf" flatShading roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.17, 0]}>
        <boxGeometry args={[0.32, 0.055, 0.31]} />
        <meshStandardMaterial color="#f7f0cf" flatShading roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.39, 0]}>
        <dodecahedronGeometry args={[0.075, 0]} />
        <meshStandardMaterial color="#dc805a" flatShading roughness={0.72} />
      </mesh>
      <mesh position={[-0.06, 0.41, 0]} rotation={[0, 0, 0.5]}>
        <torusGeometry args={[0.055, 0.014, 4, 6]} />
        <meshStandardMaterial color="#dc805a" flatShading roughness={0.72} />
      </mesh>
      <mesh position={[0.06, 0.41, 0]} rotation={[0, 0, -0.5]}>
        <torusGeometry args={[0.055, 0.014, 4, 6]} />
        <meshStandardMaterial color="#dc805a" flatShading roughness={0.72} />
      </mesh>
    </group>
  );
}

export function PassiveLeafVoxels({
  seed,
  leaves: pendingLeaves,
  busy,
  rakeActive,
  animated,
  palette,
  onCollect,
  onRakeFinished,
  onRakeCursorChange,
  onSelectionChange,
  onRakeTouch,
  onRakeCancelled,
}: {
  seed: string;
  leaves: PlantPendingLeaf[];
  busy: boolean;
  rakeActive: boolean;
  animated: boolean;
  palette: TreePalette;
  onCollect?: (leafIds: string[], origins: LeafFlightSpawn[]) => void;
  onRakeFinished?: () => void;
  onRakeCursorChange?: (point: { x: number; y: number } | null) => void;
  onSelectionChange?: (count: number) => void;
  onRakeTouch?: (origins: LeafFlightSpawn[]) => void;
  onRakeCancelled?: () => void;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  const selectedIdsRef = useRef(new Set<string>());
  const pointerIdRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const leaves = useMemo(() => buildPassiveLeaves(seed, pendingLeaves), [pendingLeaves, seed]);
  const goldenGlows = useMemo(() => leaves.filter((leaf) => leaf.tone === 'golden').map((leaf, index): GardenGlowPoint => ({
    id: leaf.id,
    position: [leaf.position[0], leaf.position[1] + 0.035, leaf.position[2]],
    size: leaf.size * 4.6,
    phase: index * 2.4,
  })), [leaves]);
  const indexById = useMemo(() => new Map(leaves.map((leaf, index) => [leaf.id, index])), [leaves]);
  const { camera, gl, invalidate } = useThree();

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (busy && !rakeActive && selectedIdsRef.current.size > 0) return;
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
  }, [busy, leaves, palette.accent, palette.leaves, rakeActive]);

  const projectedLeaves = useCallback(() => {
    const mesh = meshRef.current;
    if (!mesh) return [];
    mesh.updateWorldMatrix(true, false);
    const bounds = gl.domElement.getBoundingClientRect();
    return leaves.map((leaf) => {
      const point = mesh.localToWorld(new Vector3(...leaf.position)).project(camera);
      return {
        id: leaf.id,
        x: bounds.left + ((point.x + 1) * bounds.width) / 2,
        y: bounds.top + ((1 - point.y) * bounds.height) / 2,
        radius: 6,
      };
    });
  }, [camera, gl, leaves]);

  const originsForIds = useCallback((ids: string[]): LeafFlightSpawn[] => {
    const mesh = meshRef.current;
    if (!mesh) return [];
    mesh.updateWorldMatrix(true, false);
    const bounds = gl.domElement.getBoundingClientRect();
    return ids.flatMap((id) => {
      const leaf = leaves[indexById.get(id) ?? -1];
      if (!leaf) return [];
      const point = mesh.localToWorld(new Vector3(...leaf.position)).project(camera);
      const size = 22;
      return [{ rect: {
        left: bounds.left + ((point.x + 1) * bounds.width) / 2 - size / 2,
        top: bounds.top + ((1 - point.y) * bounds.height) / 2 - size / 2,
        width: size,
        height: size,
      }, tone: leaf.tone } satisfies LeafFlightSpawn];
    });
  }, [camera, gl, indexById, leaves]);

  const markSelected = useCallback((ids: string[]) => {
    const mesh = meshRef.current;
    if (!mesh || ids.length === 0) return;
    let changed = false;
    const freshIds: string[] = [];
    for (const id of ids) {
      if (selectedIdsRef.current.has(id)) continue;
      const index = indexById.get(id);
      if (index === undefined) continue;
      selectedIdsRef.current.add(id);
      freshIds.push(id);
      const hidden = new Object3D();
      hidden.position.set(...leaves[index]!.position);
      hidden.scale.setScalar(0.001);
      hidden.updateMatrix();
      mesh.setMatrixAt(index, hidden.matrix);
      changed = true;
    }
    if (changed) {
      mesh.instanceMatrix.needsUpdate = true;
      invalidate();
    }
    if (changed) onSelectionChange?.(selectedIdsRef.current.size);
    if (freshIds.length > 0) onRakeTouch?.(originsForIds(freshIds));
  }, [indexById, invalidate, leaves, onRakeTouch, onSelectionChange, originsForIds]);

  const updateRakePath = useCallback((point: { x: number; y: number }) => {
    const previous = lastPointerRef.current ?? point;
    const newlyTouched = findLeavesTouchedBySweep(projectedLeaves(), previous, point, 21);
    markSelected(newlyTouched);
    lastPointerRef.current = point;
    onRakeCursorChange?.(point);
  }, [markSelected, onRakeCursorChange, projectedLeaves]);

  const onPointerDown = useCallback((event: ThreeEvent<PointerEvent>) => {
    if (!rakeActive || busy || pointerIdRef.current !== null || event.button !== 0) return;
    event.stopPropagation();
    pointerIdRef.current = event.pointerId;
    selectedIdsRef.current.clear();
    lastPointerRef.current = { x: event.clientX, y: event.clientY };
    updateRakePath({ x: event.clientX, y: event.clientY });
  }, [busy, rakeActive, updateRakePath]);

  const completeSweep = useCallback((pointerId: number, cancelled: boolean, finalPoint?: { x: number; y: number }) => {
    if (pointerIdRef.current !== pointerId) return;
    if (!cancelled && finalPoint) updateRakePath(finalPoint);
    const ids = [...selectedIdsRef.current];
    const origins = originsForIds(ids);
    pointerIdRef.current = null;
    lastPointerRef.current = null;
    onRakeCursorChange?.(null);
    if (!cancelled && ids.length > 0) onCollect?.(ids, origins);
    if (cancelled && ids.length > 0) onRakeCancelled?.();
    onRakeFinished?.();
  }, [onCollect, onRakeCancelled, onRakeCursorChange, onRakeFinished, originsForIds, updateRakePath]);

  useEffect(() => {
    if (!rakeActive) return;
    const onMove = (event: PointerEvent) => {
      if (pointerIdRef.current !== event.pointerId) return;
      updateRakePath({ x: event.clientX, y: event.clientY });
    };
    const onUp = (event: PointerEvent) => completeSweep(event.pointerId, false, { x: event.clientX, y: event.clientY });
    const onCancel = (event: PointerEvent) => completeSweep(event.pointerId, true);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [completeSweep, rakeActive, updateRakePath]);

  useEffect(() => {
    if (rakeActive || busy) return;
    pointerIdRef.current = null;
    lastPointerRef.current = null;
    selectedIdsRef.current.clear();
    const mesh = meshRef.current;
    if (mesh) {
      leaves.forEach((leaf, index) => {
        mesh.setColorAt(index, new Color(leaf.tone === 'golden' ? palette.accent : palette.leaves[2]));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    onRakeCursorChange?.(null);
    onSelectionChange?.(0);
  }, [busy, leaves, onRakeCursorChange, onSelectionChange, palette.accent, palette.leaves, rakeActive]);

  if (leaves.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={meshRef} args={[undefined, undefined, Math.max(1, leaves.length)]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" flatShading roughness={0.72} />
      </instancedMesh>
      <GardenGlow points={goldenGlows} animated={animated} hiddenIds={selectedIdsRef} />
      {rakeActive && !busy ? (
        <mesh
          position={[0, 0.34, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerDown={onPointerDown}
        >
          <planeGeometry args={[3.5, 2.05]} />
          <meshBasicMaterial transparent opacity={0} colorWrite={false} depthWrite={false} />
        </mesh>
      ) : null}
    </group>
  );
}
