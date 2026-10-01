import type { OrthographicCamera } from 'three';

export const PLANT_CAMERA_FREE_ZOOM_RANGE = [0.55, 2.05] as const;

export function resolvePlantCameraOffset(offset: number, treeHeight: number) {
  const growthProgress = Math.max(0, Math.min(1, (treeHeight - 0.78) / (4.55 - 0.78)));
  const limit = 0.32 + growthProgress * 0.5;
  return Math.max(-limit, Math.min(limit, Number.isFinite(offset) ? offset : 0));
}

export function frameMyPlantCamera(camera: OrthographicCamera, width: number, height: number, treeHeight: number, verticalOffset = 0, currentZoom?: number, zoomRange: readonly [number, number] = [0.88, 1.12]) {
  const fitZoom = Math.min(width / 4.85, height / 7.45);
  const growthProgress = Math.max(0, Math.min(1, (treeHeight - 0.78) / (4.55 - 0.78)));
  const seedlingZoom = 1 + (1 - growthProgress) * 0.18;
  const matureFit = 1 - growthProgress * 0.28;
  const shortSceneFit = 1 - growthProgress * (1 - Math.min(1, Math.max(0.68, height / 600)));
  const matureLift = growthProgress * 0.35;
  const boundedOffset = resolvePlantCameraOffset(verticalOffset, treeHeight);
  const zoom = Math.max(1, fitZoom * seedlingZoom * matureFit * shortSceneFit);
  camera.zoom = currentZoom === undefined
    ? zoom
    : Math.max(zoom * zoomRange[0], Math.min(zoom * zoomRange[1], currentZoom));
  camera.position.set(5.8, 7.2 + boundedOffset + matureLift, 9.5);
  camera.lookAt(0, treeHeight * 0.43 + boundedOffset + matureLift, 0);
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
