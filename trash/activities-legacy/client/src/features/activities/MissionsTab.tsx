import { useEffect, useMemo, useState } from 'react';
import { addDaysSaoPaulo, getTodaySaoPaulo, getWeekStartSaoPaulo } from '@shared/utils/timezone';
import type { ActivityLogRecord } from '@shared/activities';
import { QuestCard } from '@/components/quests/QuestCard';
import { hasCachedQuests } from '@/components/quests/quest-cache';
import { PageLoader } from '@/components/ui/PageLoader';
import { useAuth } from '@/hooks/useAuth';
import type { useActivitiesData } from './useActivitiesData';

const LABELS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

/** Aba Missões — missões em destaque; insights de ritmo em seção secundária. */
export function MissionsTab({ data }: { data: ReturnType<typeof useActivitiesData> }) {
  const { user } = useAuth();
  const [questsReady, setQuestsReady] = useState(() => hasCachedQuests(user?.id));
  const today = getTodaySaoPaulo();
  const monday = getWeekStartSaoPaulo();
  const [selected, setSelected] = useState(today);
  useEffect(() => {
    setSelected(today);
  }, [today]);
  const week = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDaysSaoPaulo(monday, index)),
    [monday],
  );
  const logsByDay = useMemo(() => {
    const map = new Map<string, ActivityLogRecord[]>();
    for (const log of data.logs) {
      const list = map.get(log.day_key) ?? [];
      list.push(log);
      map.set(log.day_key, list);
    }
    return map;
  }, [data.logs]);
  const selectedLogs = logsByDay.get(selected) ?? [];
  const weekCounts = useMemo(() => week.map((day) => logsByDay.get(day)?.length ?? 0), [week, logsByDay]);
  const weekLogCount = weekCounts.reduce((sum, count) => sum + count, 0);
  const activeDays = weekCounts.filter((count) => count > 0).length;
  const uniqueActivities = new Set(
    week.flatMap((day) => (logsByDay.get(day) ?? []).map((log) => log.activity_id)),
  ).size;
  const maxDayCount = Math.max(1, ...weekCounts);
  const selectedLabel = selected === today
    ? 'Hoje'
    : new Date(`${selected}T12:00:00-03:00`).toLocaleDateString('pt-BR', {
        weekday: 'long', day: 'numeric', month: 'long',
      });

  return (
    <div className="missions-tab">
      {!questsReady && <PageLoader />}
      <div className={`missions-tab__content${questsReady ? '' : ' missions-tab__content--loading'}`}>
      <QuestCard onInitialLoadComplete={() => setQuestsReady(true)} />

      {data.insights.length > 0 ? (
        <section className="missions-insights" aria-label="Insights de atividade">
          {data.insights.map((insight) => (
            <article key={insight.id} className="missions-insights__card">
              <h3>{insight.title}</h3>
              <p>{insight.body}</p>
            </article>
          ))}
        </section>
      ) : null}

      <section className="missions-week" aria-labelledby="missions-week-title">
        <header className="missions-week__header">
          <div>
            <span>ATIVIDADES</span>
            <h3 id="missions-week-title">Seu ritmo esta semana</h3>
          </div>
          <p>{weekLogCount} registro{weekLogCount === 1 ? '' : 's'}</p>
        </header>
        <div className="missions-week__stats" aria-label={`${activeDays} dias ativos, ${uniqueActivities} atividades diferentes`}>
          <div><strong>{activeDays}</strong><span>dias ativos</span></div>
          <div><strong>{uniqueActivities}</strong><span>atividades</span></div>
        </div>
        <div className="missions-week__chart" role="group" aria-label="Registros por dia nesta semana">
          {week.map((day, index) => {
            const count = weekCounts[index] ?? 0;
            const has = count > 0;
            const barHeight = has ? Math.max(16, count / maxDayCount * 100) : 6;
            return (
              <button
                key={day}
                type="button"
                className={`missions-week__day${day === selected ? ' is-selected' : ''}${has ? ' has-activity' : ''}`}
                onClick={() => setSelected(day)}
                aria-pressed={day === selected}
                aria-label={`${LABELS[index]}, dia ${day.slice(8)}: ${count} registro${count === 1 ? '' : 's'}`}
              >
                <span className="missions-week__bar-wrap"><i style={{ height: `${barHeight}%` }} /></span>
                <strong>{LABELS[index]}</strong>
                <small>{day.slice(8)}</small>
              </button>
            );
          })}
        </div>
        <div className="missions-week__selected" aria-live="polite">
          <strong>{selectedLabel}</strong>
          {selectedLogs.length === 0 ? (
            <p>Nenhuma atividade registrada.</p>
          ) : (
            <ul>
              {selectedLogs.slice(0, 3).map((log) => (
                <li key={log.id}>
                  <span>{log.activity_name_snapshot}</span>
                  {log.xp_awarded > 0 ? <small>+{log.xp_awarded} XP</small> : null}
                </li>
              ))}
              {selectedLogs.length > 3 ? <li className="missions-week__more">+{selectedLogs.length - 3} outras atividades</li> : null}
            </ul>
          )}
        </div>
      </section>
      </div>
    </div>
  );
}

/** @deprecated alias — use MissionsTab */
export const InsightsTab = MissionsTab;
