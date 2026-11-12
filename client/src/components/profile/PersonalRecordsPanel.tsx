import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Flame, Medal, Sparkles, Trophy } from 'lucide-react';
import { computePersonalRecords } from '@shared/personal-records';
import { useApp } from '@/hooks/useApp';

const NOVO_RECORDE_DIAS = 7;
const RECORDE_QUENTE_HORAS = 24;
const PREVIEW_LIMIT = 5;

function formatRecordDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

const RANK_MEDALS = [{ icon: Crown }, { icon: Trophy }, { icon: Medal }] as const;

/** Preview dos 5 recordes mais recentes — lista completa em /recordes. */
export function PersonalRecordsPanel() {
  const { history, ensureHistory, historyLoading } = useApp();
  const [openedAt] = useState(() => Date.now());

  useEffect(() => {
    void ensureHistory();
  }, [ensureHistory]);

  const records = useMemo(() => {
    const map = computePersonalRecords(history);
    return [...map.values()].sort(
      (a, b) => new Date(b.concluido_em).getTime() - new Date(a.concluido_em).getTime(),
    );
  }, [history]);

  const preview = records.slice(0, PREVIEW_LIMIT);
  const novoLimite = openedAt - NOVO_RECORDE_DIAS * 24 * 60 * 60 * 1000;
  const quenteLimite = openedAt - RECORDE_QUENTE_HORAS * 60 * 60 * 1000;
  const novosCount = records.filter((r) => new Date(r.concluido_em).getTime() >= novoLimite).length;

  return (
    <section className="ev-card records1" aria-labelledby="records1-title">
      <div className="records1__head">
        <h3 id="records1-title" className="ev-title-sm">
          <Trophy size={18} aria-hidden /> Recordes
        </h3>
        {records.length > 0 && <span className="ev-chip" data-tone="dourada">{records.length}</span>}
      </div>
      <p className="records1__sub">
        Melhor volume por exercício.
        {novosCount > 0 && (
          <strong> {novosCount} {novosCount === 1 ? 'novo' : 'novos'} essa semana!</strong>
        )}
      </p>
      {historyLoading && <p className="records1__sub">Carregando recordes...</p>}
      {!historyLoading && records.length === 0 && (
        <p className="records1__sub">Complete treinos para começar a bater recordes.</p>
      )}
      {!historyLoading && preview.length > 0 && (
        <ul className="records1__list">
          {preview.map((r, i) => {
            const dataRecorde = new Date(r.concluido_em).getTime();
            const recente = !Number.isNaN(dataRecorde) && dataRecorde >= novoLimite;
            const quente = !Number.isNaN(dataRecorde) && dataRecorde >= quenteLimite;
            const medal = RANK_MEDALS[i];
            const MedalIcon = medal?.icon ?? Medal;
            return (
              <li key={`${r.slug}:${r.modo}`} className={`records1__row${quente ? ' is-hot' : ''}`}>
                <MedalIcon className={`records1__medal records1__medal--${i}`} size={18} aria-hidden />
                <span className="records1__name">
                  <span>
                    {r.nome}
                    {quente ? (
                      <em className="ev-chip" data-tone="treino"><Flame size={10} aria-hidden /> Quente</em>
                    ) : recente ? (
                      <em className="ev-chip" data-tone="dourada"><Sparkles size={10} aria-hidden /> Novo</em>
                    ) : null}
                  </span>
                  <small>batido em {formatRecordDate(r.concluido_em)}</small>
                </span>
                <strong className="records1__value">
                  {r.melhor_valor}
                  {r.unidade === 'segundos' ? 's' : ' reps'}
                </strong>
              </li>
            );
          })}
        </ul>
      )}
      {records.length > 0 && (
        <Link to="/recordes" className="ev-link records1__more">
          {records.length > PREVIEW_LIMIT ? 'Ver todos os recordes' : 'Ver recordes'}
        </Link>
      )}
    </section>
  );
}
