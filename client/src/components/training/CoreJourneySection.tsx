import { useMemo } from 'react';
import { Sprout } from 'lucide-react';
import { toLocalDateKey } from '@/lib/utils';

const JOURNEY_LENGTH = 30;
const MILESTONES = new Set([10, 20, 30]);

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
    <section
      className={`core-journey${done ? ' is-complete' : ''}`}
      aria-label="Jornada de Core"
    >
      <div className="core-journey__ambient" aria-hidden>
        <span className="core-journey__vine core-journey__vine--a" />
        <span className="core-journey__vine core-journey__vine--b" />
        <Sprout className="core-journey__sprout" size={28} strokeWidth={1.35} />
      </div>

      <div className="core-journey__header">
        <div>
          <small>Jornada de Core</small>
          <strong>
            {done
              ? '30 de 30 · concluída'
              : `${completedDays} de ${JOURNEY_LENGTH}`}
          </strong>
        </div>
        <span className="core-journey__pct" aria-hidden>
          {pct}%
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
        <span style={{ width: `${pct}%` }} />
      </div>

      <div
        className="core-journey__trail"
        role="img"
        aria-label={`${completedDays} de ${JOURNEY_LENGTH} dias com treino`}
      >
        {Array.from({ length: JOURNEY_LENGTH }, (_, index) => {
          const day = index + 1;
          const complete = day <= completedDays;
          const current = !done && completedDays > 0 && day === completedDays;
          const milestone = MILESTONES.has(day);
          const classes = [
            'core-journey__seed',
            complete ? 'is-complete' : '',
            current ? 'is-current' : '',
            milestone ? 'is-milestone' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <span
              key={day}
              className={classes}
              data-day={day}
              title={milestone ? `Marco ${day}` : `Dia ${day}`}
            >
              {milestone ? <em>{day}</em> : null}
            </span>
          );
        })}
      </div>

      <p className="core-journey__hint">
        {done
          ? 'Jornada concluída — 30 dias com treino.'
          : nextMilestone
            ? `1 avanço por dia com treino · próximo marco: ${nextMilestone}`
            : '1 avanço por dia com treino'}
      </p>
    </section>
  );
}
