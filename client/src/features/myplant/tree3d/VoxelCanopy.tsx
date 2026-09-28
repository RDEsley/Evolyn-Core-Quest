import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Object3D } from 'three';
import type { TreeCanopyCluster, TreeLeafVoxel } from './tree3d.types';

interface Props {
  leaves: readonly TreeLeafVoxel[];
  clusters: readonly TreeCanopyCluster[];
  colors: readonly string[];
  quality: 'low' | 'medium' | 'high';
}

export function VoxelCanopy({ leaves, clusters, colors, quality }: Props) {
  const meshRef = useRef<InstancedMesh>(null);
  const visibleLeaves = useMemo(() => {
    if (quality === 'high') return leaves;
    const limit = quality === 'low' ? 58 : 82;
    return leaves.slice(0, Math.min(limit, leaves.length));
  }, [leaves, quality]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const instance = new Object3D();
    visibleLeaves.forEach((leaf, index) => {
      instance.position.set(...leaf.position);
      instance.rotation.set(...leaf.rotation);
      instance.scale.setScalar(leaf.size);
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
      mesh.setColorAt(index, new Color(colors[leaf.tone % colors.length]));
    });
    mesh.count = visibleLeaves.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [colors, visibleLeaves]);

  return (
    <group>
      {clusters.map((cluster) => (
        <mesh key={`${cluster.id}-heart`} position={cluster.center} scale={[cluster.radius * 1.02, cluster.radius * 0.72, cluster.radius * 0.92]}>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={colors[1]} flatShading roughness={0.88} />
        </mesh>
      ))}
      <instancedMesh ref={meshRef} args={[undefined, undefined, Math.max(1, visibleLeaves.length)]} castShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" flatShading roughness={0.82} />
      </instancedMesh>
    </group>
  );
}
