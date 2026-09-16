/**
 * A playlist pública fica vazia enquanto não houver prova por faixa de origem e
 * licença redistribuível. O player trata a ausência como áudio indisponível.
 */
const TRAINING_MUSIC_FILES = [] as const;

export type TrainingMusicTrack = {
  id: string;
  index: number;
  label: string;
  fileName: string;
  src: string;
};

export const TRAINING_MUSIC_TRACKS: TrainingMusicTrack[] = TRAINING_MUSIC_FILES.map((fileName, index) => ({
  id: `training-track-${index + 1}`,
  index: index + 1,
  label: `Faixa ${index + 1}`,
  fileName,
  src: `/media/exercises_musics/${encodeURIComponent(fileName)}`,
}));

export const TRAINING_MUSIC_SRCS = TRAINING_MUSIC_TRACKS.map((track) => track.src);

export function shuffleTrainingTracks(
  tracks: readonly string[],
  previousTrack?: string,
  random: () => number = Math.random,
): string[] {
  const shuffled = [...tracks];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  if (previousTrack && shuffled.length > 1 && shuffled[0] === previousTrack) {
    [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
  }
  return shuffled;
}
