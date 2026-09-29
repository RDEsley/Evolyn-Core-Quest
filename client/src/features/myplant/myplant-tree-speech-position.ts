export interface MyPlantSpeechRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface PositionInput {
  anchorX: number;
  anchorY: number;
  sceneWidth: number;
  sceneHeight: number;
  bubbleWidth: number;
  bubbleHeight: number;
  obstacles?: readonly MyPlantSpeechRect[];
  margin?: number;
  gap?: number;
}

export function resolveMyPlantSpeechPosition({
  anchorX,
  anchorY,
  sceneWidth,
  sceneHeight,
  bubbleWidth,
  bubbleHeight,
  obstacles = [],
  margin = 8,
  gap = 8,
}: PositionInput): { left: number; bottom: number } | null {
  if (![anchorX, anchorY, sceneWidth, sceneHeight, bubbleWidth, bubbleHeight].every(Number.isFinite)) return null;
  if (sceneWidth <= 0 || sceneHeight <= 0 || bubbleWidth <= 0 || bubbleHeight <= 0) return null;
  if (bubbleWidth > sceneWidth - margin * 2 || bubbleHeight > sceneHeight - margin * 2) return null;

  const minCenter = margin + bubbleWidth / 2;
  const maxCenter = sceneWidth - margin - bubbleWidth / 2;
  const minBottom = margin + bubbleHeight;
  const maxBottom = sceneHeight - margin;
  const preferredBottom = anchorY - gap;
  const xCandidates = new Set([Math.max(minCenter, Math.min(maxCenter, anchorX)), minCenter, maxCenter]);
  const bottomCandidates = new Set([Math.max(minBottom, Math.min(maxBottom, preferredBottom)), minBottom, maxBottom]);

  for (const obstacle of obstacles) {
    xCandidates.add(obstacle.left - gap - bubbleWidth / 2);
    xCandidates.add(obstacle.right + gap + bubbleWidth / 2);
    bottomCandidates.add(obstacle.top - gap);
    bottomCandidates.add(obstacle.bottom + bubbleHeight + gap);
  }

  const candidates = [...xCandidates]
    .filter((left) => left >= minCenter && left <= maxCenter)
    .flatMap((left) => [...bottomCandidates]
      .filter((bottom) => bottom >= minBottom && bottom <= maxBottom && bottom <= preferredBottom)
      .map((bottom) => ({ left, bottom })))
    .filter(({ left, bottom }) => {
      const bubble = {
        left: left - bubbleWidth / 2,
        right: left + bubbleWidth / 2,
        top: bottom - bubbleHeight,
        bottom,
      };
      return obstacles.every((obstacle) =>
        bubble.right <= obstacle.left - gap
        || bubble.left >= obstacle.right + gap
        || bubble.bottom <= obstacle.top - gap
        || bubble.top >= obstacle.bottom + gap,
      );
    });

  candidates.sort((a, b) => {
    const aDistance = Math.abs(a.left - anchorX) + Math.abs(a.bottom - preferredBottom) * 1.2;
    const bDistance = Math.abs(b.left - anchorX) + Math.abs(b.bottom - preferredBottom) * 1.2;
    return aDistance - bDistance;
  });
  return candidates[0] ?? null;
}
