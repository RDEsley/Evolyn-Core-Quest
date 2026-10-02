import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTrainingMusic } from './useTrainingMusic';
import { TRAINING_MUSIC_TRACKS } from './training-music-tracks';
import { writeBlockedTrainingTrackIds } from './training-track-preferences';

const createdAudio: MockAudio[] = [];

class MockAudio extends EventTarget {
  src = '';
  preload = 'none';
  paused = true;
  currentTime = 0;
  duration = 180;
  get ended() { return this.currentTime >= this.duration; }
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
    localStorage.removeItem('evolyn:training-music-blocked-tracks:v1');
    vi.stubGlobal('Audio', MockAudio);
  });

  afterEach(() => {
    localStorage.removeItem('evolyn:training-music-muted');
    localStorage.removeItem('evolyn:training-music-blocked-tracks:v1');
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

  it('supports pause, resume, track selection, next, previous and blocked tracks', async () => {
    const { result, unmount } = renderHook(() => useTrainingMusic(true, 0.5, true));
    await waitFor(() => expect(result.current.playing).toBe(true));
    const firstTrackId = result.current.currentTrackId;
    expect(firstTrackId).toBeTruthy();

    act(() => result.current.next());
    await waitFor(() => expect(result.current.currentTrackId).not.toBe(firstTrackId));
    const nextTrackId = result.current.currentTrackId;

    act(() => result.current.previous());
    await waitFor(() => expect(result.current.currentTrackId).toBe(firstTrackId));

    act(() => result.current.selectTrack(TRAINING_MUSIC_TRACKS[4]!.id));
    await waitFor(() => expect(result.current.currentTrackId).toBe(TRAINING_MUSIC_TRACKS[4]!.id));

    act(() => result.current.togglePlayback());
    await waitFor(() => expect(result.current.playing).toBe(false));
    act(() => result.current.togglePlayback());
    await waitFor(() => expect(result.current.playing).toBe(true));

    act(() => writeBlockedTrainingTrackIds([TRAINING_MUSIC_TRACKS[4]!.id]));
    await waitFor(() => expect(result.current.currentTrackId).not.toBe(TRAINING_MUSIC_TRACKS[4]!.id));
    expect(result.current.blockedTrackIds).toContain(TRAINING_MUSIC_TRACKS[4]!.id);
    expect(nextTrackId).toBeTruthy();
    expect(createdAudio).toHaveLength(2);
    unmount();
  });

  it('keeps a manual selection when a pending automatic transition finishes later', async () => {
    const { result, unmount } = renderHook(() => useTrainingMusic(true, 0.5, true));
    const first = createdAudio[0]!;
    const second = createdAudio[1]!;
    await waitFor(() => expect(first.paused).toBe(false));
    let finishTransition!: () => void;
    second.play.mockImplementationOnce(() => new Promise<void>((resolve) => { finishTransition = resolve; }));

    act(() => first.dispatchEvent(new Event('ended')));
    const selected = TRAINING_MUSIC_TRACKS.find((track) => track.src !== second.src && track.id !== result.current.currentTrackId)!;
    act(() => result.current.selectTrack(selected.id));
    await waitFor(() => expect(result.current.currentTrackId).toBe(selected.id));

    await act(async () => finishTransition());
    expect(result.current.currentTrackId).toBe(selected.id);
    expect(first.src).toBe(selected.src);
    expect(second.src).toBe('');
    expect(second.paused).toBe(true);
    unmount();
  });

  it.each(['pause', 'global mute', 'hide'] as const)(
    'does not resume a pending automatic transition after %s',
    async (action) => {
      const frames: FrameRequestCallback[] = [];
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { frames.push(callback); return frames.length; });
      vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
      let hidden = false;
      vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
      const { result, rerender, unmount } = renderHook(
        ({ soundEnabled }) => useTrainingMusic(true, 0.5, soundEnabled),
        { initialProps: { soundEnabled: true } },
      );
      const first = createdAudio[0]!;
      const second = createdAudio[1]!;
      await waitFor(() => expect(first.paused).toBe(false));
      const originalTrackId = result.current.currentTrackId;
      let finishTransition!: () => void;
      second.play.mockImplementationOnce(() => new Promise<void>((resolve) => { finishTransition = resolve; }));
      act(() => first.dispatchEvent(new Event('ended')));

      act(() => {
        if (action === 'pause') result.current.togglePlayback();
        if (action === 'global mute') rerender({ soundEnabled: false });
        if (action === 'hide') {
          hidden = true;
          document.dispatchEvent(new Event('visibilitychange'));
        }
      });
      act(() => frames.at(-1)?.(performance.now() + 3_000));
      await act(async () => finishTransition());
      expect(result.current.currentTrackId).toBe(originalTrackId);
      expect(result.current.playing).toBe(false);
      expect(createdAudio.every((audio) => audio.paused)).toBe(true);
      unmount();
    },
  );

  it('finishes the crossfade when the user touches the page during playback', async () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { frames.push(callback); return frames.length; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    const { unmount } = renderHook(() => useTrainingMusic(true, 0.5, true));
    const first = createdAudio[0]!;
    const second = createdAudio[1]!;
    await waitFor(() => expect(first.paused).toBe(false));
    act(() => frames.at(-1)?.(performance.now() + 1_200));
    await act(async () => first.dispatchEvent(new Event('ended')));
    expect(second.paused).toBe(false);

    await act(async () => window.dispatchEvent(new Event('pointerdown')));
    act(() => frames.at(-1)?.(performance.now() + 3_000));
    expect(second.play).toHaveBeenCalledOnce();
    expect(first.paused).toBe(true);
    expect(second.paused).toBe(false);
    unmount();
  });

  it('restarts the current track when previous is pressed during the first pending transition', async () => {
    const { result, unmount } = renderHook(() => useTrainingMusic(true, 0.5, true));
    const first = createdAudio[0]!;
    const second = createdAudio[1]!;
    await waitFor(() => expect(first.paused).toBe(false));
    const originalTrackId = result.current.currentTrackId;
    let finishTransition!: () => void;
    second.play.mockImplementationOnce(() => new Promise<void>((resolve) => { finishTransition = resolve; }));
    first.currentTime = first.duration;
    act(() => first.dispatchEvent(new Event('ended')));

    await act(async () => result.current.previous());
    await act(async () => finishTransition());
    expect(result.current.currentTrackId).toBe(originalTrackId);
    expect(first.currentTime).toBe(0);
    expect(first.paused).toBe(false);
    expect(second.src).toBe('');
    unmount();
  });

  it('does not activate an incoming track blocked while its playback is pending', async () => {
    const { result, unmount } = renderHook(() => useTrainingMusic(true, 0.5, true));
    const first = createdAudio[0]!;
    const second = createdAudio[1]!;
    await waitFor(() => expect(first.paused).toBe(false));
    const originalTrackId = result.current.currentTrackId;
    let finishTransition!: () => void;
    second.play.mockImplementationOnce(() => new Promise<void>((resolve) => { finishTransition = resolve; }));
    first.currentTime = first.duration;
    first.paused = true;
    act(() => first.dispatchEvent(new Event('ended')));
    const incoming = TRAINING_MUSIC_TRACKS.find((track) => track.src === second.src)!;

    act(() => writeBlockedTrainingTrackIds([incoming.id]));
    await act(async () => finishTransition());
    expect(result.current.currentTrackId).not.toBe(originalTrackId);
    expect(result.current.currentTrackId).not.toBe(incoming.id);
    expect(second.src).not.toBe(incoming.src);
    expect(second.paused).toBe(false);
    expect(result.current.playing).toBe(true);
    expect(result.current.blockedTrackIds).toContain(incoming.id);
    unmount();
  });

  it('reports stopped playback when the previous track ended and the next track cannot play', async () => {
    const { result, unmount } = renderHook(() => useTrainingMusic(true, 0.5, true));
    const first = createdAudio[0]!;
    const second = createdAudio[1]!;
    await waitFor(() => expect(first.paused).toBe(false));
    first.currentTime = first.duration;
    first.paused = true;
    second.play.mockRejectedValueOnce(new Error('Playback unavailable'));
    await act(async () => first.dispatchEvent(new Event('ended')));
    expect(result.current.playing).toBe(false);
    expect(result.current.blocked).toBe(true);
    expect(second.src).toBe('');
    unmount();
  });

  it('finishes a crossfade at the latest music volume', async () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { frames.push(callback); return frames.length; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    const { rerender, unmount } = renderHook(
      ({ volume }) => useTrainingMusic(true, volume, true),
      { initialProps: { volume: 0.5 } },
    );
    const first = createdAudio[0]!;
    const second = createdAudio[1]!;
    await waitFor(() => expect(first.paused).toBe(false));
    await act(async () => first.dispatchEvent(new Event('ended')));
    rerender({ volume: 0.2 });
    act(() => frames.at(-1)?.(performance.now() + 3_000));
    expect(second.volume).toBeCloseTo(0.144);
    expect(first.paused).toBe(true);
    unmount();
  });
});
