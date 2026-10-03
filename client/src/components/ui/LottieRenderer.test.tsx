import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LottieRenderer from './LottieRenderer';

const animation = vi.hoisted(() => ({ pause: vi.fn(), play: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
const setSpeed = vi.hoisted(() => vi.fn());
const lottieOptions = vi.hoisted(() => ({ current: null as { onComplete?: () => void; onDOMLoaded?: () => void } | null }));
vi.mock('lottie-react', () => ({ useLottie: (options: { onComplete?: () => void; onDOMLoaded?: () => void }) => {
  lottieOptions.current = options;
  return { View: null, setSpeed, animationItem: animation };
} }));

describe('Lottie animation lifecycle', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
  it('keeps the static fallback until the animation DOM is ready', () => {
    render(<LottieRenderer data={{}} loop fallback={<span>Marca de reserva</span>} />);
    expect(screen.getByText('Marca de reserva')).toBeInTheDocument();
    act(() => lottieOptions.current?.onDOMLoaded?.());
    expect(screen.queryByText('Marca de reserva')).not.toBeInTheDocument();
  });
  it('suspends looping animation offscreen and lets lottie-react own the completion listener', () => {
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
    expect(lottieOptions.current?.onComplete).toBe(onComplete);
    expect(animation.addEventListener).not.toHaveBeenCalled();
    unmount();
    expect(animation.removeEventListener).not.toHaveBeenCalled();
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
