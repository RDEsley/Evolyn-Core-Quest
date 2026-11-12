import { useMemo } from 'react';
import { Sprout } from 'lucide-react';
import { toLocalDateKey } from '@/lib/utils';

const JOURNEY_LENGTH = 30;
const MILESTONES = [10, 20, 30] as const;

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

  const done = completedDays >= JOURNEY_LENGTH;
  const nextMilestone =
    completedDays < 10 ? 10 : completedDays < 20 ? 20 : completedDays < 30 ? 30 : null;

  return (
    <section
      className={`core-journey ev-card ev-card--tinted ev-art ev-art--topo${done ? ' is-complete' : ''}`}
      data-tone="treino"
      aria-label="Jornada de Core"
    >
      <div className="core-journey__ambient" aria-hidden>
        <span className="core-journey__leaf core-journey__leaf--a" />
        <span className="core-journey__leaf core-journey__leaf--b" />
        <span className="core-journey__leaf core-journey__leaf--c" />
        <Sprout className="core-journey__sprout" size={32} strokeWidth={1.35} />
      </div>

      <div className="core-journey__header">
        <div className="core-journey__titles">
          <small>Jornada de Core</small>
          <strong>{completedDays}/{JOURNEY_LENGTH}</strong>
        </div>
        <span className="core-journey__hint">
          {done ? 'Concluída' : `Próximo marco: dia ${nextMilestone}`}
        </span>
      </div>

      <div
        className="core-journey__meter"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={JOURNEY_LENGTH}
        aria-valuenow={completedDays}
        aria-label={`${completedDays} de ${JOURNEY_LENGTH} dias com treino`}
      >
        <span style={{ width: `${(completedDays / JOURNEY_LENGTH) * 100}%` }} />
      </div>

      <div
        className="core-journey__trail"
        aria-hidden="true"
      >
        {MILESTONES.map((day) => (
          <span key={day} className={completedDays >= day ? 'is-complete' : ''}>
            {completedDays >= day ? '✓ ' : ''}{day}
          </span>
        ))}
      </div>

      <span className="sr-only" role="progressbar" aria-valuemin={0} aria-valuemax={JOURNEY_LENGTH} aria-valuenow={completedDays} aria-label={`${completedDays} de ${JOURNEY_LENGTH} dias com treino`} />
    </section>
  );
}
