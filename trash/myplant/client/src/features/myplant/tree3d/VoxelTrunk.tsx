import { memo, useLayoutEffect, useRef } from 'react';
import { Color, InstancedMesh, Object3D, Vector3 } from 'three';
import type { TreeBranchSegment } from './tree3d.types';
import { TRUNK_SEGMENT_TAPER } from './tree-generator';

interface Props {
  segments: readonly TreeBranchSegment[];
  colors: readonly string[];
  taper: number;
}

function BranchInstances({ segments, colors, taper }: Props) {
  const meshRef = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const instance = new Object3D();
    const up = new Vector3(0, 1, 0);
    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index];
      const start = new Vector3(...segment.from);
      const end = new Vector3(...segment.to);
      const direction = end.clone().sub(start);
      instance.position.copy(start).add(end).multiplyScalar(0.5);
      instance.quaternion.setFromUnitVectors(up, direction.clone().normalize());
      instance.scale.set(segment.radius, direction.length(), segment.radius);
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
      mesh.setColorAt(index, new Color(colors[segment.tone % colors.length]));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [colors, segments]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, segments.length]} castShadow receiveShadow>
      <cylinderGeometry args={[taper, 1, 1, 7, 1]} />
      <meshStandardMaterial color="#ffffff" flatShading roughness={0.92} />
    </instancedMesh>
  );
}

export const VoxelTrunk = memo(function VoxelTrunk({ trunk, branches, colors }: { trunk: readonly TreeBranchSegment[]; branches: readonly TreeBranchSegment[]; colors: readonly string[] }) {
  return (
    <group>
      {trunk.length > 0 ? <BranchInstances segments={trunk} colors={colors} taper={TRUNK_SEGMENT_TAPER} /> : null}
      {branches.length > 0 ? <BranchInstances segments={branches} colors={colors} taper={0.72} /> : null}
    </group>
  );
});
