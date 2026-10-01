import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTrainingMusic } from './useTrainingMusic';

const createdAudio: MockAudio[] = [];

class MockAudio extends EventTarget {
  src = '';
  preload = 'none';
  paused = true;
  currentTime = 0;
  duration = 180;
  volume = 1;
  play = vi.fn(async () => { this.paused = false; });
  pause = vi.fn(() => { this.paused = true; });
  load = vi.fn();

  constructor() {
    super();
    createdAudio.push(this);
  }

  removeAttribute(name: string) {
    if (name === 'src') this.src = '';
  }
}

describe('useTrainingMusic audio preferences', () => {
  beforeEach(() => {
    createdAudio.length = 0;
    localStorage.setItem('evolyn:training-music-muted', '0');
    vi.stubGlobal('Audio', MockAudio);
  });

  afterEach(() => {
    localStorage.removeItem('evolyn:training-music-muted');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not play while global sound is disabled or music volume is zero', () => {
    const globalMuted = renderHook(() => useTrainingMusic(true, 0.7, false));
    expect(globalMuted.result.current.muted).toBe(true);
    expect(createdAudio).toHaveLength(2);
    expect(createdAudio.every((audio) => audio.play.mock.calls.length === 0)).toBe(true);
    globalMuted.unmount();

    createdAudio.length = 0;
    const zeroVolume = renderHook(() => useTrainingMusic(true, 0, true));
    expect(zeroVolume.result.current.muted).toBe(true);
    expect(createdAudio).toHaveLength(2);
    expect(createdAudio.every((audio) => audio.play.mock.calls.length === 0)).toBe(true);
    zeroVolume.unmount();
  });

  it('uses the music channel volume and stops the previous track after a transition', async () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    const { unmount } = renderHook(() => useTrainingMusic(true, 0.5, true));
    const first = createdAudio[0]!;
    const second = createdAudio[1]!;
    await waitFor(() => expect(first.play).toHaveBeenCalledOnce());
    expect(first.src).toBeTruthy();
    act(() => frames.at(-1)?.(performance.now() + 1_200));
    expect(first.volume).toBeCloseTo(0.36);

    act(() => first.dispatchEvent(new Event('ended')));
    await waitFor(() => expect(second.play).toHaveBeenCalledOnce());
    act(() => frames.at(-1)?.(performance.now() + 3_000));
    expect(first.pause).toHaveBeenCalled();
    unmount();
  });
});
