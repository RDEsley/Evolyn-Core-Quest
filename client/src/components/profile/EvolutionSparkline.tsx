import { useMemo } from 'react';
import { Flame } from 'lucide-react';
import { addDaysSaoPaulo, getTodaySaoPaulo } from '@shared/utils/timezone';
import { useApp } from '@/hooks/useApp';

const SHORT_DAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** Últimos 7 dias: em quais houve treino registrado. */
export function EvolutionSparkline() {
  const { history } = useApp();
  const today = getTodaySaoPaulo();

  const days = useMemo(() => {
    const trained = new Set(
      history
        .map((row) => {
          const raw = row.concluido_em;
          const iso = typeof raw === 'string' ? raw : raw instanceof Date ? raw.toISOString() : '';
          return iso.slice(0, 10);
        })
        .filter(Boolean),
    );
    return Array.from({ length: 7 }, (_, index) => {
      const day = addDaysSaoPaulo(today, index - 6);
      return { day, label: SHORT_DAYS[new Date(`${day}T12:00:00Z`).getUTCDay()], date: day.slice(8), on: trained.has(day), today: day === today };
    });
  }, [history, today]);

  const activeCount = days.filter((d) => d.on).length;

  return (
    <section className="ev-card spark1" aria-label="Treinos dos últimos 7 dias">
      <h3 className="ev-title-sm">Últimos 7 dias</h3>
      <p className="spark1__sub">
        {activeCount === 0 ? 'Nenhum treino nos últimos 7 dias.' : `${activeCount} de 7 dias com treino.`}
      </p>
      <ol className="spark1__days">
        {days.map((d) => (
          <li key={d.day} className={`${d.on ? 'is-on' : ''}${d.today ? ' is-today' : ''}`}>
            <span>{d.label}</span>
            <i role="img" aria-label={d.on ? 'Com treino' : 'Sem treino'}>{d.on ? <Flame size={14} aria-hidden /> : d.date}</i>
          </li>
        ))}
      </ol>
    </section>
  );
}
