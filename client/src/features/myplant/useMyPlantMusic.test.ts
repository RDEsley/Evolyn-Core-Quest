import { describe, expect, it } from 'vitest';
import { shuffleMyPlantTracks } from './useMyPlantMusic';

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
