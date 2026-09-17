import { LoaderCircle } from 'lucide-react';

export function MyPlantLoader({ label = 'Preparando seu jardim…' }: { label?: string }) {
  return (
    <div className="myplant-loading" role="status" aria-live="polite">
      <LoaderCircle className="myplant-loading__spinner is-spinning" aria-hidden />
      <strong>{label}</strong>
    </div>
  );
}
