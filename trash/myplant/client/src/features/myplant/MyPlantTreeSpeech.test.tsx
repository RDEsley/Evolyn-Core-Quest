import { act, render, screen } from '@testing-library/react';
import { Profiler } from 'react';
import type { CSSProperties } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MyPlantTreeSpeech } from './MyPlantTreeSpeech';

describe('MyPlantTreeSpeech', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps the spoken phrase available when reduced motion is enabled', () => {
    vi.useFakeTimers();
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    });
    const onCommit = vi.fn();
    const { container } = render(
      <Profiler id="tree-speech" onRender={onCommit}>
        <div className="myplant-scene" style={{ '--myplant-tree-anchor-x': '160px', '--myplant-tree-anchor-y': '260px' } as CSSProperties}>
          <MyPlantTreeSpeech phrases={['Vamos crescer juntos.']} enabled />
        </div>
      </Profiler>,
    );
    const scene = container.querySelector<HTMLElement>('.myplant-scene')!;
    Object.defineProperty(scene, 'clientWidth', { configurable: true, value: 320 });
    Object.defineProperty(scene, 'clientHeight', { configurable: true, value: 480 });
    scene.getBoundingClientRect = () => ({ left: 0, top: 0, right: 320, bottom: 480, width: 320, height: 480, x: 0, y: 0, toJSON: () => ({}) });

    act(() => { vi.advanceTimersByTime(14_000); });
    const bubble = container.querySelector<HTMLElement>('.myplant-tree-speech')!;
    Object.defineProperty(bubble, 'offsetWidth', { configurable: true, value: 180 });
    Object.defineProperty(bubble, 'offsetHeight', { configurable: true, value: 48 });
    act(() => { scene.dispatchEvent(new Event('myplanttreeanchor')); });

    expect(screen.getByRole('status')).toHaveTextContent('Vamos crescer juntos.');
    expect(screen.getByRole('status')).toBeVisible();
    expect(bubble.style.left).toBe('160px');
    const positionedCommitCount = onCommit.mock.calls.length;

    act(() => {
      for (const [x, y] of [[190, 250], [205, 244], [210, 242]]) {
        scene.style.setProperty('--myplant-tree-anchor-x', `${x}px`);
        scene.style.setProperty('--myplant-tree-anchor-y', `${y}px`);
        scene.dispatchEvent(new Event('myplanttreeanchor'));
      }
    });

    expect(bubble.style.left).toBe('210px');
    expect(onCommit).toHaveBeenCalledTimes(positionedCommitCount);
  });
});
