export type FloatingFeedbackKind = 'water' | 'leaves' | 'growth' | 'reward' | 'info' | 'error';

export type FloatingFeedbackItem = {
  id: string;
  text: string;
  kind: FloatingFeedbackKind;
};

export const FLOATING_FEEDBACK_MS = 1_800;
export const FLOATING_FEEDBACK_MAX = 3;

export function createFloatingFeedback(
  text: string,
  kind: FloatingFeedbackKind = 'info',
): FloatingFeedbackItem {
  return {
    id: typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `fb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    text,
    kind,
  };
}

export function enqueueFloatingFeedback(
  current: FloatingFeedbackItem[],
  next: FloatingFeedbackItem,
): FloatingFeedbackItem[] {
  return [...current, next].slice(-FLOATING_FEEDBACK_MAX);
}
