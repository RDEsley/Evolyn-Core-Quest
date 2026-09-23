export function remainingWorkoutSeconds(deadlineAt: number, now = Date.now()): number {
  if (!Number.isFinite(deadlineAt) || deadlineAt <= 0) return 0;
  return Math.max(0, Math.ceil((deadlineAt - now) / 1000));
}

export function workoutTimerDeadline(seconds: number, now = Date.now()): number | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return now + Math.ceil(seconds) * 1000;
}
