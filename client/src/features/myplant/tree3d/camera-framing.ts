import type { OrthographicCamera } from 'three';

export function resolvePlantCameraOffset(offset: number, treeHeight: number) {
  const growthProgress = Math.max(0, Math.min(1, (treeHeight - 0.78) / (4.55 - 0.78)));
  const limit = 0.22 + growthProgress * 0.3;
  return Math.max(-limit, Math.min(limit, Number.isFinite(offset) ? offset : 0));
}

export function frameMyPlantCamera(camera: OrthographicCamera, width: number, height: number, treeHeight: number, verticalOffset = 0, currentZoom?: number) {
  const fitZoom = Math.min(width / 4.85, height / 7.45);
  const growthProgress = Math.max(0, Math.min(1, (treeHeight - 0.78) / (4.55 - 0.78)));
  const seedlingZoom = 1 + (1 - growthProgress) * 0.18;
  const boundedOffset = resolvePlantCameraOffset(verticalOffset, treeHeight);
  const zoom = Math.max(1, fitZoom * seedlingZoom);
  camera.zoom = currentZoom === undefined
    ? zoom
    : Math.max(zoom * 0.88, Math.min(zoom * 1.12, currentZoom));
  camera.position.set(5.8, 7.2 + boundedOffset, 9.5);
  camera.lookAt(0, treeHeight * 0.43 + boundedOffset, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return zoom;
}

export function stepPlantCameraYawReturn(yaw: number, deltaSeconds: number) {
  if (!Number.isFinite(yaw)) return 0;
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return yaw;
  const nextYaw = yaw * Math.exp(-Math.min(deltaSeconds, 0.05) / 0.15);
  return Math.abs(nextYaw) < 0.002 ? 0 : nextYaw;
}
