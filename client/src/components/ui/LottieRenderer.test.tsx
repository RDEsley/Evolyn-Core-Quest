import { act, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LottieRenderer from './LottieRenderer';

const animation = vi.hoisted(() => ({ pause: vi.fn(), play: vi.fn(), setSpeed: vi.fn(), setSubframe: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
const setSpeed = vi.hoisted(() => vi.fn());
const lottieOptions = vi.hoisted(() => ({ current: null as { autoplay?: boolean; onComplete?: () => void; onDOMLoaded?: () => void } | null }));
vi.mock('lottie-react', () => ({ useLottie: (options: { autoplay?: boolean; onComplete?: () => void; onDOMLoaded?: () => void }) => {
  lottieOptions.current = options;
  return { View: <span data-testid="rendered-frames" />, setSpeed, animationItem: animation };
} }));

describe('Lottie animation lifecycle', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
  it('keeps the static fallback until the animation DOM is ready', () => {
    render(<LottieRenderer data={{}} loop fallback={<span>Marca de reserva</span>} />);
    expect(screen.getByText('Marca de reserva')).toBeInTheDocument();
    expect(screen.getByTestId('rendered-frames').parentElement).toHaveStyle({ visibility: 'hidden' });
    act(() => lottieOptions.current?.onDOMLoaded?.());
    expect(screen.queryByText('Marca de reserva')).not.toBeInTheDocument();
    expect(screen.getByTestId('rendered-frames').parentElement).not.toHaveStyle({ visibility: 'hidden' });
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
    expect(lottieOptions.current?.autoplay).toBe(false);
    expect(animation.play).not.toHaveBeenCalled();
    act(() => notify([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(animation.play).toHaveBeenCalledOnce();
    animation.pause.mockClear();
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
  it('uses source frames only when requested and leaves other animations interpolated', () => {
    const data = {};
    const { rerender } = render(<LottieRenderer data={data} loop subframes={false} />);
    expect(animation.setSubframe).toHaveBeenCalledWith(false);
    expect(animation.setSpeed).toHaveBeenCalledWith(1);
    rerender(<LottieRenderer data={data} loop subframes={false} />);
    expect(animation.setSubframe).toHaveBeenCalledTimes(1);
    expect(animation.setSpeed).toHaveBeenCalledTimes(1);
    rerender(<LottieRenderer data={data} loop />);
    expect(animation.setSubframe).toHaveBeenLastCalledWith(true);
  });
  it('shows the fallback again when data changes until the new DOM is ready', () => {
    const first = {};
    const second = {};
    const { rerender } = render(<LottieRenderer data={first} loop fallback={<span>Reserva</span>} />);
    act(() => lottieOptions.current?.onDOMLoaded?.());
    expect(screen.queryByText('Reserva')).not.toBeInTheDocument();
    rerender(<LottieRenderer data={second} loop fallback={<span>Reserva</span>} />);
    expect(screen.getByText('Reserva')).toBeInTheDocument();
    act(() => lottieOptions.current?.onDOMLoaded?.());
    expect(screen.queryByText('Reserva')).not.toBeInTheDocument();
  });
  it('pauses an intersecting animation behind an inert overlay and resumes it on close', async () => {
    let notify!: IntersectionObserverCallback;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) { notify = callback; }
      observe = vi.fn();
      disconnect = vi.fn();
    });
    render(<main data-testid="background"><div aria-hidden="true"><LottieRenderer data={{}} loop /></div></main>);
    act(() => notify([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    animation.play.mockClear();
    animation.pause.mockClear();
    await act(async () => { screen.getByTestId('background').setAttribute('inert', ''); });
    expect(animation.pause).toHaveBeenCalledOnce();
    expect(animation.play).not.toHaveBeenCalled();
    await act(async () => { screen.getByTestId('background').removeAttribute('inert'); });
    expect(animation.play).toHaveBeenCalledOnce();
  });
  it('rebinds visibility ancestors when a shared portal changes owner', async () => {
    const oldOwner = document.createElement('main');
    const newOwner = document.createElement('section');
    const host = document.createElement('div');
    oldOwner.setAttribute('inert', '');
    oldOwner.append(host);
    document.body.append(oldOwner, newOwner);
    const data = {};
    const view = render(createPortal(<LottieRenderer data={data} loop visibilityRoot={oldOwner} />, host));
    expect(animation.play).not.toHaveBeenCalled();
    newOwner.append(host);
    animation.play.mockClear();
    animation.pause.mockClear();
    view.rerender(createPortal(<LottieRenderer data={data} loop visibilityRoot={newOwner} />, host));
    expect(animation.play).toHaveBeenCalledOnce();
    expect(animation.setSpeed).toHaveBeenCalledTimes(1);
    await act(async () => { oldOwner.removeAttribute('inert'); });
    expect(animation.play).toHaveBeenCalledTimes(1);
    await act(async () => { newOwner.setAttribute('inert', ''); });
    expect(animation.pause).toHaveBeenCalledOnce();
    view.unmount();
    oldOwner.remove();
    newOwner.remove();
  });
});
