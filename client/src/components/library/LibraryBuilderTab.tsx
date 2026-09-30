import { ExerciseLibraryContent } from './ExerciseLibraryContent';

export function LibraryBuilderTab({ onAddToWorkout }: { onAddToWorkout: (slug: string) => void }) {
  return <ExerciseLibraryContent embedded onAddToWorkout={onAddToWorkout} />;
}
