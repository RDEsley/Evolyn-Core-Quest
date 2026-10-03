import { describe, expect, it } from 'vitest';
import {
  createFloatingFeedback,
  enqueueFloatingFeedback,
  FLOATING_FEEDBACK_MAX,
} from './floating-feedback';

describe('floating feedback queue', () => {
  it('replaces the previous water confirmation while preserving growth feedback', () => {
    const water = createFloatingFeedback('+250 ml', 'water');
    const growth = createFloatingFeedback('Crescimento +1 dia', 'growth');
    const nextWater = createFloatingFeedback('+500 ml', 'water');
    const current = [water, growth];

    expect(enqueueFloatingFeedback(current, nextWater)).toEqual([growth, nextWater]);
    expect(current).toEqual([water, growth]);
  });

  it('returns the same confirmation identity when a state updater is replayed', () => {
    const water = createFloatingFeedback('+500 ml', 'water');
    const current = [createFloatingFeedback('Rega salva', 'info')];
    const update = () => enqueueFloatingFeedback(current, water);

    expect(update()).toEqual(update());
    expect(update().at(-1)).toBe(water);
  });

  it('preserves the queue cap for non-water feedback', () => {
    const current = Array.from({ length: FLOATING_FEEDBACK_MAX }, (_, index) => (
      createFloatingFeedback(`Folhas ${index}`, 'leaves')
    ));
    const next = createFloatingFeedback('Crescimento +1 dia', 'growth');

    expect(enqueueFloatingFeedback(current, next)).toEqual([...current.slice(1), next]);
  });
});
