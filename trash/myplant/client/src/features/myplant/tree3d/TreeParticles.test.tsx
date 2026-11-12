import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GardenFireflies } from './TreeParticles';
import type { GardenGlowPoint } from './GardenGlow';

const mocks = vi.hoisted(() => ({ glow: vi.fn(() => null) }));
vi.mock('./GardenGlow', () => ({ GardenGlow: mocks.glow }));
afterEach(() => { cleanup(); mocks.glow.mockClear(); });
function points() {
  return (mocks.glow.mock.lastCall as unknown as [{ points: GardenGlowPoint[] }])[0].points;
}
describe('garden fireflies', () => {
  it('distributes a small deterministic group around the tree rather than in one clump', () => {
    const view = render(<GardenFireflies seed="evolyn" height={2} animated />);
    const initial = points();
    expect(initial).toHaveLength(6);
    expect(initial.every((point) => point.position.every(Number.isFinite) && point.size > 0)).toBe(true);
    expect(Math.max(...initial.map((point) => point.position[0])) - Math.min(...initial.map((point) => point.position[0]))).toBeGreaterThan(1);
    view.rerender(<GardenFireflies seed="evolyn" height={2} animated={false} />);
    expect(points()).toEqual(initial);
    expect(mocks.glow.mock.lastCall).toEqual([expect.objectContaining({ floating: true, animated: false }), undefined]);
  });
  it('scales flight height and varies the positions per garden', () => {
    const view = render(<GardenFireflies seed="a" height={1} animated={false} />);
    const initial = points();
    view.rerender(<GardenFireflies seed="a" height={4} animated={false} />);
    expect(points()[0]!.position[1]).toBeGreaterThan(initial[0]!.position[1]);
    view.rerender(<GardenFireflies seed="b" height={1} animated={false} />);
    expect(points()).not.toEqual(initial);
  });
});
