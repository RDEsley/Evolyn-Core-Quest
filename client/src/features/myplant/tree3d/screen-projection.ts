export interface ScreenPoint {
  x: number;
  y: number;
}

const BUTTERFLY_HIT_TARGET_HALF_SIZE_PX = 26;

export function projectNdcToScreen(
  point: { x: number; y: number; z: number },
  viewport: { width: number; height: number },
): ScreenPoint | null {
  if (
    !Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z) ||
    viewport.width <= 0 || viewport.height <= 0 ||
    point.z < -1 || point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1
  ) return null;

  const screenPoint = {
    x: ((point.x + 1) / 2) * viewport.width,
    y: ((1 - point.y) / 2) * viewport.height,
  };
  if (
    screenPoint.x < BUTTERFLY_HIT_TARGET_HALF_SIZE_PX ||
    screenPoint.x > viewport.width - BUTTERFLY_HIT_TARGET_HALF_SIZE_PX ||
    screenPoint.y < BUTTERFLY_HIT_TARGET_HALF_SIZE_PX ||
    screenPoint.y > viewport.height - BUTTERFLY_HIT_TARGET_HALF_SIZE_PX
  ) return null;
  return screenPoint;
}
