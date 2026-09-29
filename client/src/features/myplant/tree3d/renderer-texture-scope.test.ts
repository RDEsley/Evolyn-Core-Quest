import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture, type WebGLRenderer } from 'three';
import { trackRendererLookupTexture } from './renderer-texture-scope';

describe('renderer lookup texture lifetime', () => {
  it('releases a shared lookup once and restores material hooks without disposing user textures', () => {
    const scene = new Group();
    const materials = [new MeshStandardMaterial(), new MeshStandardMaterial()];
    const originalCompile = vi.fn();
    materials[0].onBeforeCompile = originalCompile;
    const originalKey = materials[0].customProgramCacheKey();
    scene.add(new Mesh(new BoxGeometry(), materials));
    scene.add(new Mesh(new BoxGeometry(), materials[0]));
    const cleanup = trackRendererLookupTexture(scene);
    const lookup = new Texture();
    lookup.name = 'DFG_LUT';
    const dispose = vi.spyOn(lookup, 'dispose');
    const userTexture = new Texture();
    const disposeUser = vi.spyOn(userTexture, 'dispose');
    const uniform = { value: null as Texture | null };
    for (const material of materials) {
      material.onBeforeCompile({
        uniforms: { dfgLUT: uniform, map: { value: userTexture } },
        vertexShader: '', fragmentShader: '',
      } as unknown as Parameters<MeshStandardMaterial['onBeforeCompile']>[0], {} as WebGLRenderer);
    }
    // WebGLRenderer fills the uniform after onBeforeCompile returns.
    uniform.value = lookup;
    expect(materials[0].customProgramCacheKey()).toBe(originalKey);
    expect(originalCompile).toHaveBeenCalledOnce();
    cleanup();
    cleanup();
    expect(dispose).toHaveBeenCalledOnce();
    expect(disposeUser).not.toHaveBeenCalled();
    expect(materials[0].onBeforeCompile).toBe(originalCompile);
    expect(materials[0].customProgramCacheKey()).toBe(originalKey);
  });

  it('can unmount before compilation and mount again without leaving wrappers', () => {
    const scene = new Group();
    const material = new MeshStandardMaterial();
    const originalCompile = material.onBeforeCompile;
    scene.add(new Mesh(new BoxGeometry(), material));
    trackRendererLookupTexture(scene)();
    expect(material.onBeforeCompile).toBe(originalCompile);
    trackRendererLookupTexture(scene)();
    expect(material.onBeforeCompile).toBe(originalCompile);
  });
});
