import { useMemo } from 'react';
import { toLocalDateKey } from '@/lib/utils';

const JOURNEY_LENGTH = 30;

interface Props {
  /** Datas de treinos (histórico). 1 avanço por dia com treino. */
  workoutDates: Array<string | Date>;
  /** Inclui o dia de hoje se acabou de salvar (opcional). */
  includeToday?: boolean;
}

/**
 * Jornada de Core — 30 dias com treino (1 avanço/dia).
 * Não auto-reseta ao completar 30.
 */
export function CoreJourneySection({ workoutDates, includeToday = false }: Props) {
  const completedDays = useMemo(() => {
    const days = new Set<string>();
    for (const entry of workoutDates) {
      days.add(typeof entry === 'string' ? toLocalDateKey(entry) : toLocalDateKey(entry));
    }
    if (includeToday) days.add(toLocalDateKey(new Date()));
    return Math.min(days.size, JOURNEY_LENGTH);
  }, [workoutDates, includeToday]);

  const pct = Math.round((completedDays / JOURNEY_LENGTH) * 100);
  const done = completedDays >= JOURNEY_LENGTH;
  const nextMilestone =
    completedDays < 10 ? 10 : completedDays < 20 ? 20 : completedDays < 30 ? 30 : null;

  return (
    <section className="core-journey" aria-label="Jornada de Core">
      <div className="core-journey__header">
        <div>
          <small>Jornada de Core</small>
          <strong>
            {done
              ? '30 de 30 · concluída'
              : `${completedDays} de ${JOURNEY_LENGTH}`}
          </strong>
        </div>
        <span>{pct}%</span>
      </div>
      <div
        className="core-journey__grid"
        role="img"
        aria-label={`${completedDays} de ${JOURNEY_LENGTH} dias com treino`}
      >
        {Array.from({ length: JOURNEY_LENGTH }, (_, index) => (
          <span
            key={index}
            className={`${index < completedDays ? 'is-complete' : ''}${index === completedDays - 1 ? ' is-current' : ''}`}
          />
        ))}
      </div>
      <p className="core-journey__hint">
        {done
          ? 'Ciclo completo. Novo ciclo virá em breve — progresso preservado.'
          : nextMilestone
            ? `1 avanço por dia com treino · próximo marco: ${nextMilestone}`
            : '1 avanço por dia com treino'}
      </p>
    </section>
  );
}
