import type { OrthographicCamera } from 'three';

export function frameMyPlantCamera(camera: OrthographicCamera, width: number, height: number, treeHeight: number) {
  const zoom = Math.min(width / 4.85, height / 7.45);
  camera.zoom = Math.max(1, zoom);
  camera.position.set(5.8, 7.2, 9.5);
  camera.lookAt(0, treeHeight * 0.43, 0);
  camera.updateProjectionMatrix();
}

export function stepPlantCameraYawReturn(yaw: number, deltaSeconds: number) {
  if (!Number.isFinite(yaw)) return 0;
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return yaw;
  const nextYaw = yaw * Math.exp(-Math.min(deltaSeconds, 0.05) / 0.15);
  return Math.abs(nextYaw) < 0.002 ? 0 : nextYaw;
}
