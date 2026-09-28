import type { OrthographicCamera } from 'three';

export function frameMyPlantCamera(camera: OrthographicCamera, width: number, height: number, treeHeight: number) {
  const zoom = Math.min(width / 4.85, height / 7.45);
  camera.zoom = Math.max(1, zoom);
  camera.position.set(5.8, 7.2, 9.5);
  camera.lookAt(0, treeHeight * 0.43, 0);
  camera.updateProjectionMatrix();
}
