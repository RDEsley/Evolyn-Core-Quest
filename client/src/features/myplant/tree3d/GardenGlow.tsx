import { useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, InstancedMesh, Object3D, Quaternion } from 'three';
import type { TreePoint } from './tree3d.types';

export interface GardenGlowPoint {
  id: string;
  position: TreePoint;
  size: number;
  phase: number;
}

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = `
  varying vec2 vUv;
  uniform vec3 glowColor;
  uniform float sparkle;
  void main() {
    vec2 offset = vUv - 0.5;
    float distance = length(offset);
    float halo = pow(max(0.0, 1.0 - distance * 2.0), 3.0);
    float core = 1.0 - smoothstep(0.015, 0.07, distance);
    vec2 star = abs(vUv - vec2(0.72, 0.68));
    float rays = exp(-min(star.x, star.y) * 110.0) * max(0.0, 1.0 - length(star) * 6.0);
    float alpha = mix(halo * 0.55 + core * 0.95, halo * 0.35 + rays * 0.85, sparkle);
    gl_FragColor = vec4(mix(glowColor, vec3(1.0, 1.0, 0.88), core * (1.0 - sparkle)), alpha);
  }
`;

/** Halos suaves em um único draw call; não adicionam luzes/shadows por partícula. */
export function GardenGlow({ points, animated, floating = false, hiddenIds }: {
  points: readonly GardenGlowPoint[];
  animated: boolean;
  floating?: boolean;
  hiddenIds?: RefObject<Set<string>>;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  const instance = useMemo(() => new Object3D(), []);
  const worldRotation = useMemo(() => new Quaternion(), []);
  const uniforms = useMemo(() => ({
    glowColor: { value: new Color(floating ? '#e1fda6' : '#ffd24f') },
    sparkle: { value: floating ? 0 : 1 },
  }), [floating]);

  useFrame(({ clock, camera }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const time = animated ? clock.elapsedTime : 0;
    mesh.getWorldQuaternion(worldRotation).invert();
    instance.quaternion.copy(worldRotation).multiply(camera.quaternion);
    points.forEach((point, index) => {
      const phase = time * 0.55 + point.phase;
      instance.position.set(
        point.position[0] + (floating ? Math.sin(phase) * 0.25 : 0),
        point.position[1] + (floating ? Math.sin(phase * 1.4) * 0.12 : 0),
        point.position[2] + (floating ? Math.cos(phase) * 0.18 : 0),
      );
      const pulse = 0.84 + Math.sin(time * 1.7 + point.phase) * (animated ? 0.16 : 0);
      instance.scale.setScalar(hiddenIds?.current.has(point.id) ? 0 : point.size * pulse);
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (points.length === 0) return null;
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, points.length]} frustumCulled={false} raycast={() => {}}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial
        uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader}
        transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false}
      />
    </instancedMesh>
  );
}
