import { Droplets, Sprout } from 'lucide-react';

export function MyPlantLoader({ label = 'Preparando seu jardim…' }: { label?: string }) {
  return (
    <div className="myplant-loading" role="status" aria-live="polite">
      <div className="myplant-loading__scene" aria-hidden>
        <span><Sprout /></span>
        <i><Droplets /></i>
      </div>
      <strong>{label}</strong>
      <div className="myplant-loading__track"><span /></div>
    </div>
  );
}
