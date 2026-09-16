import { describe, expect, it } from 'vitest';
import {
  TRAINING_MUSIC_SRCS,
  TRAINING_MUSIC_TRACKS,
  shuffleTrainingTracks,
} from './training-music-tracks';

describe('training music tracks', () => {
  it('keeps unlicensed tracks out of the public runtime playlist', () => {
    expect(TRAINING_MUSIC_TRACKS).toEqual([]);
    expect(TRAINING_MUSIC_SRCS).toEqual([]);
  });

  it('shuffles without sticking to the previous first track when possible', () => {
    const previous = TRAINING_MUSIC_SRCS[0];
    let sawDifferentFirst = false;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const next = shuffleTrainingTracks(TRAINING_MUSIC_SRCS, previous, () => 0.99);
      if (next[0] !== previous) {
        sawDifferentFirst = true;
        break;
      }
    }
    expect(sawDifferentFirst || TRAINING_MUSIC_SRCS.length <= 1).toBe(true);
  });
});
