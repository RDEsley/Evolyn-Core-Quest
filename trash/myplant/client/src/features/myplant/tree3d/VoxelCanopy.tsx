import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Object3D } from 'three';
import type { TreeCanopyCluster, TreeLeafVoxel } from './tree3d.types';
import { createSeedlingLeafShape, SEEDLING_LEAF_EXTRUSION } from './seedling-leaf';

interface Props {
  leaves: readonly TreeLeafVoxel[];
  clusters: readonly TreeCanopyCluster[];
  colors: readonly string[];
  quality: 'low' | 'medium' | 'high';
  sprouting?: boolean;
  pine?: boolean;
  blossoms?: boolean;
}

export const VoxelCanopy = memo(function VoxelCanopy({ leaves, clusters, colors, quality, sprouting = false, pine = false, blossoms = false }: Props) {
  const meshRef = useRef<InstancedMesh>(null);
  const seedlingLeafShape = useMemo(() => createSeedlingLeafShape(), []);
  const visibleLeaves = useMemo(() => {
    if (sprouting || pine) return [];
    if (quality === 'high') return leaves;
    const limit = quality === 'low' ? 58 : 82;
    return leaves.slice(0, Math.min(limit, leaves.length));
  }, [leaves, quality, sprouting, pine]);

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
          {pine ? <coneGeometry args={[1, 1.9, 7]} /> : <dodecahedronGeometry args={[1, 0]} />}
          <meshStandardMaterial color={colors[1]} roughness={0.88} />
        </mesh>
      )) : null}
      {blossoms && !sprouting ? clusters.slice(0, quality === 'low' ? 5 : 9).map(cluster => <mesh key={`${cluster.id}-flower`} position={[cluster.center[0] + cluster.radius * 0.45, cluster.center[1] + cluster.radius * 0.35, cluster.center[2] + cluster.radius * 0.6]} scale={cluster.radius * 0.12}><dodecahedronGeometry args={[1, 0]} /><meshStandardMaterial color={colors[3]} roughness={0.75} /></mesh>) : null}
      {sprouting && clusters[0] ? [0, Math.PI, Math.PI / 2].map((angle, index) => {
        const cluster = clusters[0]!;
        const radius = cluster.radius;
        return (
          <group
            key={`seedling-leaf-${index}`}
            position={[cluster.center[0], cluster.center[1] - (index === 2 ? 0 : radius * 0.15), cluster.center[2]]}
            rotation={[0, angle, index === 2 ? 0.55 : 0.2]}
            scale={radius * (index === 2 ? 1.25 : 1.9)}
          >
            <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow>
              <extrudeGeometry args={[seedlingLeafShape, SEEDLING_LEAF_EXTRUSION]} />
              <meshStandardMaterial color={colors[index === 0 ? 2 : 1]} roughness={0.8} />
            </mesh>
            <mesh position={[0.45, 0.025, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[0.008, 0.8, 0.008]}>
              <cylinderGeometry args={[1, 1, 1, 5]} />
              <meshStandardMaterial color={colors[3]} roughness={0.85} />
            </mesh>
          </group>
        );
      }) : null}
      <instancedMesh ref={meshRef} args={[undefined, undefined, Math.max(1, visibleLeaves.length)]} castShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" flatShading roughness={0.82} />
      </instancedMesh>
    </group>
  );
});
