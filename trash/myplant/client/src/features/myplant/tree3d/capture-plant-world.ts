import {
  OrthographicCamera,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import type { Camera, Scene, WebGLRenderer } from 'three';

export async function capturePlantWorld(renderer: WebGLRenderer, scene: Scene, camera: Camera, focusY: number, treeHeight: number): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const width = 720;
  const height = 520;
  const target = new WebGLRenderTarget(width, height, {
    format: RGBAFormat,
    type: UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
  });
  target.texture.colorSpace = SRGBColorSpace;
  const previousTarget = renderer.getRenderTarget();
  const previousAutoClear = renderer.autoClear;
  const orthographic = camera as OrthographicCamera;
  const previousCamera = {
    left: orthographic.left,
    right: orthographic.right,
    top: orthographic.top,
    bottom: orthographic.bottom,
    zoom: orthographic.zoom,
    position: orthographic.position.clone(),
    quaternion: orthographic.quaternion.clone(),
  };
  const previousViewport = new Vector4();
  renderer.getViewport(previousViewport);
  const pixels = new Uint8Array(width * height * 4);

  try {
    renderer.autoClear = true;
    orthographic.left = -width / 2;
    orthographic.right = width / 2;
    orthographic.top = height / 2;
    orthographic.bottom = -height / 2;
    orthographic.zoom = Math.min(width / 4.8, height / Math.max(3.2, treeHeight * 1.12 + 1.5));
    orthographic.position.set(5.8, 7.2, 9.5);
    orthographic.lookAt(0, focusY, 0);
    orthographic.updateProjectionMatrix();
    orthographic.updateMatrixWorld();
    renderer.setRenderTarget(target);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);

    const output = document.createElement('canvas');
    output.width = width;
    output.height = height;
    const context = output.getContext('2d');
    if (!context) return null;
    const image = context.createImageData(width, height);
    const rowLength = width * 4;
    for (let row = 0; row < height; row += 1) {
      const sourceStart = (height - row - 1) * rowLength;
      image.data.set(pixels.subarray(sourceStart, sourceStart + rowLength), row * rowLength);
    }
    context.putImageData(image, 0, 0);
    return output.toDataURL('image/png');
  } catch {
    return null;
  } finally {
    renderer.setRenderTarget(previousTarget);
    renderer.setViewport(previousViewport);
    renderer.autoClear = previousAutoClear;
    orthographic.left = previousCamera.left;
    orthographic.right = previousCamera.right;
    orthographic.top = previousCamera.top;
    orthographic.bottom = previousCamera.bottom;
    orthographic.zoom = previousCamera.zoom;
    orthographic.position.copy(previousCamera.position);
    orthographic.quaternion.copy(previousCamera.quaternion);
    orthographic.updateProjectionMatrix();
    target.dispose();
  }
}
