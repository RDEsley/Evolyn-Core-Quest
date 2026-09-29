import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LottieRenderer from './LottieRenderer';

const animation = vi.hoisted(() => ({ pause: vi.fn(), play: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
const setSpeed = vi.hoisted(() => vi.fn());
vi.mock('lottie-react', () => ({ useLottie: () => ({ View: null, setSpeed, animationItem: animation }) }));

describe('Lottie animation lifecycle', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
  it('suspends looping animation offscreen and cleans the observer and completion listener', () => {
    let notify!: IntersectionObserverCallback;
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) { notify = callback; }
      observe = vi.fn();
      disconnect = disconnect;
    });
    const { unmount, rerender } = render(<LottieRenderer data={{}} loop />);
    expect(animation.play).toHaveBeenCalled();
    act(() => notify([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(animation.pause).toHaveBeenCalledOnce();
    const onComplete = vi.fn();
    rerender(<LottieRenderer data={{}} loop={false} onComplete={onComplete} />);
    expect(animation.addEventListener).toHaveBeenCalledWith('complete', expect.any(Function));
    unmount();
    expect(animation.removeEventListener).toHaveBeenCalledWith('complete', expect.any(Function));
    expect(disconnect).toHaveBeenCalled();
  });
  it('pauses when backgrounded and resumes on visibility without recreating the player', () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    const { unmount } = render(<LottieRenderer data={{}} loop />);
    animation.play.mockClear();
    visibility.mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(animation.pause).toHaveBeenCalledOnce();
    visibility.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(animation.play).toHaveBeenCalledOnce();
    unmount();
    animation.pause.mockClear();
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(animation.pause).not.toHaveBeenCalled();
  });
});
