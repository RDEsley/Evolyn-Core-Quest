import type { ReactNode } from 'react';
import { Sprout } from 'lucide-react';

export function EvolynEmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <section className="evolyn-empty-state">
      <span className="evolyn-empty-state__art" aria-hidden>
        {icon ?? <Sprout size={34} />}
      </span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {action}
    </section>
  );
}
