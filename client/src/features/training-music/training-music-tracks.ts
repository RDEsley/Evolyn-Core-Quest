const TRAINING_MUSIC_FILES = [
  'background-music-training (1).mp3', 'background-music-training (2).mp3', 'background-music-training (3).mp3',
  'background-music-training (4).mp3', 'background-music-training (5).mp3', 'background-music-training (6).mp3',
  'background-music-training (7).mp3', 'background-music-training (8).mp3', 'background-music-training (9).mp3',
  'background-music-training (10).mp3', 'background-music-training (11).mp3', 'background-music-training (12).mp3',
  'background-music-training (13).mp3', 'background-music-training (14).mp3', 'background-music-training (15).mp3',
  'background-music-training (16).mp3', 'background-music-training (17).mp3', 'background-music-training (18).mp3',
  'background-music-training (19).mp3', 'background-music-training (20).mp3', 'background-music-training (21).mp3',
] as const;

const TRAINING_TRACK_NAMES = [
  'Nexora', 'Velune', 'Kryon', 'Solven', 'Aevix', 'Lumora', 'Zenvik', 'Orvane', 'Tyrel', 'Noxen', 'Vaylo',
  'Rynex', 'Calira', 'Orynn', 'Zephra', 'Naveli', 'Eryx', 'Liora', 'Vexel', 'Sorev', 'Auralis',
] as const;

export type TrainingMusicTrack = { id: string; index: number; label: string; fileName: string; src: string };

export const TRAINING_MUSIC_TRACKS: TrainingMusicTrack[] = TRAINING_MUSIC_FILES.map((fileName, index) => ({
  id: `training-track-${index + 1}`,
  index: index + 1,
  label: TRAINING_TRACK_NAMES[index] ?? `Evolyn ${index + 1}`,
  fileName,
  src: `/media/exercises_musics/${encodeURIComponent(fileName)}`,
}));

export const TRAINING_MUSIC_SRCS = TRAINING_MUSIC_TRACKS.map((track) => track.src);

export function shuffleTrainingTracks(tracks: readonly string[], previousTrack?: string, random: () => number = Math.random): string[] {
  const shuffled = [...tracks];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  if (previousTrack && shuffled.length > 1 && shuffled[0] === previousTrack) [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
  return shuffled;
}
