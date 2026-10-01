import { ExerciseLibraryContent } from './ExerciseLibraryContent';
import type { WorkoutQueueItem } from '@/types';

interface Props {
  onAddToWorkout: (slug: string) => void;
  selectedQueue: WorkoutQueueItem[];
  onRemoveFromWorkout: (index: number) => void;
}

export function LibraryBuilderTab({ onAddToWorkout, selectedQueue, onRemoveFromWorkout }: Props) {
  return (
    <ExerciseLibraryContent
      embedded
      onAddToWorkout={onAddToWorkout}
      selectedQueue={selectedQueue}
      onRemoveFromQueue={onRemoveFromWorkout}
    />
  );
}
