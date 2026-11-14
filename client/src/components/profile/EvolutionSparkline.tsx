import { useMemo } from 'react';
import { Flame } from 'lucide-react';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { weekDays, weekdayOfDayKey } from '@shared/routine';
import { useApp } from '@/hooks/useApp';

const SHORT_DAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** Treinos desta semana (seg–dom), no mesmo recorte da sequência semanal. */
export function EvolutionSparkline() {
  const { history } = useApp();
  const today = getTodaySaoPaulo();

  const days = useMemo(() => {
    const trained = new Set(
      history
        .map((row) => {
          const raw = row.concluido_em;
          const date = typeof raw === 'string' || raw instanceof Date ? new Date(raw) : null;
          // Dia de São Paulo, não o dia UTC: treino às 22h não pode cair no dia seguinte.
          return date && Number.isFinite(date.getTime()) ? getTodaySaoPaulo(date) : '';
        })
        .filter(Boolean),
    );
    return weekDays(today).map((day) => ({
      day,
      label: SHORT_DAYS[weekdayOfDayKey(day)],
      date: day.slice(8),
      on: trained.has(day),
      today: day === today,
      future: day > today,
    }));
  }, [history, today]);

  const activeCount = days.filter((d) => d.on).length;

  return (
    <section className="ev-card spark1" aria-label="Treinos desta semana">
      <h3 className="ev-title-sm">Esta semana</h3>
      <p className="spark1__sub">
        {activeCount === 0
          ? 'Nenhum treino nesta semana ainda.'
          : `${activeCount} ${activeCount === 1 ? 'dia' : 'dias'} com treino nesta semana.`}
      </p>
      <ol className="spark1__days">
        {days.map((d) => (
          <li key={d.day} className={`${d.on ? 'is-on' : ''}${d.today ? ' is-today' : ''}${d.future ? ' is-future' : ''}`}>
            <span>{d.label}</span>
            <i role="img" aria-label={d.on ? 'Com treino' : d.future ? 'Ainda não chegou' : 'Sem treino'}>
              {d.on ? <Flame size={14} aria-hidden /> : d.date}
            </i>
          </li>
        ))}
      </ol>
    </section>
  );
}
