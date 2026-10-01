import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shuffleMyPlantTracks, useMyPlantMusic } from './useMyPlantMusic';

describe('MyPlant music playlist', () => {
  it('keeps every track exactly once in each randomized cycle', () => {
    const tracks = ['garden-a.mp3', 'garden-b.mp3', 'garden-c.mp3'];
    const shuffled = shuffleMyPlantTracks(tracks, undefined, () => 0.35);

    expect(shuffled).toHaveLength(tracks.length);
    expect(new Set(shuffled)).toEqual(new Set(tracks));
  });

  it('does not repeat the previous song at the boundary between cycles', () => {
    const tracks = ['garden-a.mp3', 'garden-b.mp3', 'garden-c.mp3'];
    const shuffled = shuffleMyPlantTracks(tracks, 'garden-a.mp3', () => 0);

    expect(shuffled[0]).not.toBe('garden-a.mp3');
  });
});

describe('MyPlant music continuity', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the playing song and volume on the first scrolling gesture, and cleans up on exit', async () => {
    const players: FakeAudio[] = [];
    class FakeAudio extends EventTarget {
      paused = true;
      src = '';
      currentTime = 0;
      volume = 0;
      preload = '';
      play = vi.fn(async () => { this.paused = false; });
      pause = vi.fn(() => { this.paused = true; });
      removeAttribute = vi.fn(() => { this.src = ''; });
      constructor() { super(); players.push(this); }
    }
    vi.stubGlobal('Audio', FakeAudio);
    localStorage.removeItem('evolyn:myplant-music-muted');
    const { unmount } = renderHook(() => useMyPlantMusic(true, 0.7));
    await act(async () => { await Promise.resolve(); });
    const current = players[0];
    current.volume = 0.15;
    const song = current.src;
    await act(async () => {
      window.dispatchEvent(new Event('pointerdown'));
      window.dispatchEvent(new Event('keydown'));
      await Promise.resolve();
    });
    expect(current.play).toHaveBeenCalledOnce();
    expect(current.volume).toBe(0.15);
    expect(current.src).toBe(song);
    expect(current.pause).not.toHaveBeenCalled();
    unmount();
    expect(players.every((audio) => audio.pause.mock.calls.length === 1)).toBe(true);
  });
});
