import { describe, expect, it } from 'vitest';
import { findLeavesTouchedBySweep } from './rake-collision';

describe('findLeavesTouchedBySweep', () => {
  const leaves = [
    { id: 'near', x: 40, y: 10, radius: 3 },
    { id: 'edge', x: 58, y: 10, radius: 3 },
    { id: 'far', x: 90, y: 60, radius: 3 },
  ];

  it('collects leaves crossed between pointer events, including the rake head radius', () => {
    expect(findLeavesTouchedBySweep(leaves, { x: 0, y: 10 }, { x: 70, y: 10 }, 4))
      .toEqual(['near', 'edge']);
  });

  it('handles a stationary pointer and does not collect a distant leaf', () => {
    expect(findLeavesTouchedBySweep(leaves, { x: 40, y: 10 }, { x: 40, y: 10 }, 0))
      .toEqual(['near']);
  });

  it('works with a reversed and diagonal sweep', () => {
    expect(findLeavesTouchedBySweep(leaves, { x: 70, y: 10 }, { x: 0, y: 10 }, 4))
      .toEqual(['near', 'edge']);
    expect(findLeavesTouchedBySweep([{ id: 'diagonal', x: 40, y: 40, radius: 0 }],
      { x: 0, y: 0 }, { x: 80, y: 80 }, 1)).toEqual(['diagonal']);
  });
});
