import { Material, Mesh, Texture, type Object3D } from 'three';

/**
 * Three r186 shares DFG_LUT across renderers, but renderer.dispose() leaves its
 * texture listener attached. Capture the public shader uniform so disposing a
 * garden also releases that listener (and the detached canvas it retains).
 * Texture.dispose() keeps the source data available for another live renderer.
 */
export function trackRendererLookupTexture(scene: Object3D): () => void {
  const uniforms = new Set<{ value: unknown }>();
  const restore: Array<() => void> = [];
  const materials = new Set<Material>();

  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const meshMaterials: Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of meshMaterials) {
      if (materials.has(material)) continue;
      materials.add(material);
      const compile = material.onBeforeCompile;
      const cacheKey = material.customProgramCacheKey;
      const originalKey = cacheKey.call(material);
      material.onBeforeCompile = function (shader, renderer) {
        compile.call(this, shader, renderer);
        if (shader.uniforms.dfgLUT) uniforms.add(shader.uniforms.dfgLUT);
      };
      // The wrapper does not change the shader, so keep its original cache key.
      material.customProgramCacheKey = () => originalKey;
      restore.push(() => {
        material.onBeforeCompile = compile;
        material.customProgramCacheKey = cacheKey;
      });
    }
  });

  return () => {
    const textures = new Set<Texture>();
    for (const uniform of uniforms) {
      if (uniform.value instanceof Texture && uniform.value.name === 'DFG_LUT') {
        textures.add(uniform.value);
      }
    }
    for (const texture of textures) texture.dispose();
    for (const reset of restore) reset();
    uniforms.clear();
    restore.length = 0;
  };
}
