import { Lightbulb } from 'lucide-react';
import type { EvolynInsight } from '@shared/activities';

export function InsightCard({ insight }: { insight: EvolynInsight | null }) {
  if (!insight) return null;
  return (
    <article className="insight-card" aria-labelledby="insight-title">
      <div className="insight-card__ambient" aria-hidden />
      <div className="insight-card__mark" aria-hidden>
        <Lightbulb size={16} strokeWidth={2.2} />
      </div>
      <div className="insight-card__body">
        <p className="insight-card__eyebrow">Insight Evolyn</p>
        <h3 id="insight-title" className="insight-card__title">
          {insight.title}
        </h3>
        <p className="insight-card__text">{insight.body}</p>
      </div>
    </article>
  );
}
