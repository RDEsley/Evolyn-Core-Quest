export interface RakePoint {
  x: number;
  y: number;
}

export interface ProjectedGardenLeaf {
  id: string;
  x: number;
  y: number;
  radius: number;
}

function distanceToSegmentSquared(point: RakePoint, start: RakePoint, end: RakePoint): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    const px = point.x - start.x;
    const py = point.y - start.y;
    return px * px + py * py;
  }
  const projection = Math.max(0, Math.min(1,
    ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared,
  ));
  const nearestX = start.x + projection * dx;
  const nearestY = start.y + projection * dy;
  const px = point.x - nearestX;
  const py = point.y - nearestY;
  return px * px + py * py;
}

export function findLeavesTouchedBySweep(
  leaves: ProjectedGardenLeaf[],
  start: RakePoint,
  end: RakePoint,
  rakeRadius = 20,
): string[] {
  return leaves
    .filter((leaf) => {
      const radius = Math.max(0, rakeRadius) + Math.max(0, leaf.radius);
      return distanceToSegmentSquared(leaf, start, end) <= radius * radius;
    })
    .map((leaf) => leaf.id);
}
