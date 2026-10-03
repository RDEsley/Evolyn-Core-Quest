import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Object3D } from 'three';
import type { TreeCanopyCluster, TreeLeafVoxel } from './tree3d.types';

interface Props {
  leaves: readonly TreeLeafVoxel[];
  clusters: readonly TreeCanopyCluster[];
  colors: readonly string[];
  quality: 'low' | 'medium' | 'high';
  sprouting?: boolean;
}

export function VoxelCanopy({ leaves, clusters, colors, quality, sprouting = false }: Props) {
  const meshRef = useRef<InstancedMesh>(null);
  const visibleLeaves = useMemo(() => {
    if (sprouting) return [];
    if (quality === 'high') return leaves;
    const limit = quality === 'low' ? 58 : 82;
    return leaves.slice(0, Math.min(limit, leaves.length));
  }, [leaves, quality, sprouting]);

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
    mesh.computeBoundingSphere();
  }, [colors, visibleLeaves]);

  return (
    <group>
      {!sprouting ? clusters.map((cluster) => (
        <mesh key={`${cluster.id}-heart`} position={cluster.center} scale={[cluster.radius * 1.02, cluster.radius * 0.82, cluster.radius * 0.92]}>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={colors[1]} roughness={0.88} />
        </mesh>
      )) : null}
      {sprouting && clusters[0] ? (
        <mesh position={clusters[0].center} scale={[clusters[0].radius * 0.62, clusters[0].radius * 0.92, clusters[0].radius * 0.62]}>
          <sphereGeometry args={[1, 10, 8]} />
          <meshStandardMaterial color={colors[2]} roughness={0.85} />
        </mesh>
      ) : null}
      {sprouting && clusters[0] ? [-1, 1].map((direction) => {
        const cluster = clusters[0]!;
        const radius = cluster.radius;
        return (
          <mesh
            key={`seedling-leaf-${direction}`}
            position={[cluster.center[0] + direction * radius * 0.86, cluster.center[1] - radius * 0.18, cluster.center[2]]}
            rotation={[0.12, direction * 0.08, direction * 0.23]}
            scale={[radius * 1.25, radius * 0.5, radius * 0.9]}
          >
            <sphereGeometry args={[1, 12, 8]} />
            <meshStandardMaterial color={colors[direction < 0 ? 1 : 2]} roughness={0.84} />
          </mesh>
        );
      }) : null}
      <instancedMesh ref={meshRef} args={[undefined, undefined, Math.max(1, visibleLeaves.length)]} castShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" flatShading roughness={0.82} />
      </instancedMesh>
    </group>
  );
}
