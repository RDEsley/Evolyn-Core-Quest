const ROOT = '/media/myplant';

const MYPLANT_MUSIC_FILENAMES = [
  'calm-piano.mp3', 'leberch-piano.mp3', 'leberch-unbreakable-ties.mp3', 'leberch-wedding.mp3',
  'lovely-piano.mp3', 'maksymmalko-piano.mp3', 'marlowemusic-peaceful-piano.mp3',
  'mickeyscat-moment-of-peace.mp3', 'paulyudin-piano.mp3', 'peaceful-piano.mp3',
  'the-mountain-inspiring-emotional.mp3', 'the-mountain-interstellar.mp3', 'the-mountain-love.mp3',
] as const;

export const MYPLANT_MUSIC_TRACKS = MYPLANT_MUSIC_FILENAMES.map(
  (fileName) => `${ROOT}/music/${encodeURIComponent(fileName)}`,
);
