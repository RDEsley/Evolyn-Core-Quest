import type { TreePalette } from "./tree3d.types";

/** A handful of static meshes, no extra render loop or texture downloads. */
export function GardenThemeDecor({ palette }: { palette: TreePalette }) {
  const crystals = palette.groundDecoration === 'myplant_ground_crystals' || palette.groundDecoration === 'myplant_ground_stars';
  if ((!palette.environment || palette.environment === 'myplant_theme_summer') && !crystals && palette.groundDecoration !== 'myplant_ground_snow') return null;
  const halloween = palette.environment === "myplant_theme_halloween";
  const winter = palette.environment === "myplant_theme_winter" || palette.groundDecoration === 'myplant_ground_snow';
  const locations = [
    [-1.5, 0.22, -0.5],
    [1.5, 0.22, 0.3],
    [-0.6, 0.22, 1],
  ] as const;
  return (
    <group>
      {locations.map((position, index) => (
        <group key={index} position={position}>
          {halloween ? (
            <>
              <mesh position={[0, 0.1, 0]} scale={[0.15, 0.12, 0.14]}>
                <sphereGeometry args={[1, 8, 6]} />
                <meshStandardMaterial color="#e39136" roughness={0.85} />
              </mesh>
              <mesh position={[0, 0.24, 0]}>
                <boxGeometry args={[0.035, 0.065, 0.035]} />
                <meshStandardMaterial color="#526e3e" />
              </mesh>
              {[-0.045, 0.045].map((x) => (
                <mesh key={x} position={[x, 0.14, 0.132]}>
                  <boxGeometry args={[0.025, 0.025, 0.008]} />
                  <meshStandardMaterial
                    color="#493056"
                    emissive="#f4b665"
                    emissiveIntensity={0.45}
                  />
                </mesh>
              ))}
            </>
          ) : winter ? (
            <mesh scale={[0.16, 0.09, 0.14]}>
              <sphereGeometry args={[1, 7, 5]} />
              <meshStandardMaterial color="#edf7f5" roughness={0.9} />
            </mesh>
          ) : (
            <mesh position={[0, 0.12, 0]} scale={[0.07, 0.22, 0.07]}>
              <octahedronGeometry args={[1, 0]} />
              <meshStandardMaterial
                color={palette.leaves[3]}
                emissive={palette.leaves[3]}
                emissiveIntensity={0.15}
                roughness={0.65}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
