import { useEffect, useMemo, useState } from 'react';
import { Dumbbell, ListChecks, Sparkles } from 'lucide-react';
import { countDaySummaryActions, countUniqueCompletedActivities } from '@shared/home/day-summary-actions';
import { getHourSaoPaulo } from '@shared/utils/timezone';
import type { DaySnapshot } from '@/lib/api/day';

type DaySummaryTone =
  | 'morning'
  | 'pending'
  | 'risk'
  | 'first_action'
  | 'progressing'
  | 'secured'
  | 'meta_full';

function resolveTone(input: {
  diaAtivo: boolean;
  hour: number;
  actionsDone: number;
  treinoHoje: boolean;
  activityXp: number;
  activityCap: number;
}): DaySummaryTone {
  const { diaAtivo, hour, actionsDone, treinoHoje, activityXp, activityCap } = input;
  if (activityCap > 0 && activityXp >= activityCap) return 'meta_full';
  if (diaAtivo && (actionsDone >= 3 || treinoHoje)) return 'secured';
  if (actionsDone >= 2 || (diaAtivo && actionsDone >= 1)) return 'progressing';
  if (actionsDone === 1 || (diaAtivo && actionsDone === 0 && treinoHoje)) return 'first_action';
  if (diaAtivo) return 'secured';
  if (hour >= 19) return 'risk';
  if (hour < 12) return 'morning';
  return 'pending';
}

function buildCopy(
  tone: DaySummaryTone,
  actionsDone: number,
  treinoHoje: boolean,
  giftReady: boolean,
  activityXp: number,
  activityCap: number,
): {
  kicker: string;
  title: string;
  hint: string;
} {
  switch (tone) {
    case 'morning':
      return {
        kicker: 'Bom dia',
        title: 'O dia ainda está aberto.',
        hint: 'Uma ação válida (atividade, check ou treino) já garante o Dia Ativo.',
      };
    case 'pending':
      return {
        kicker: 'Ainda dá tempo',
        title: 'Nenhuma ação registrada ainda.',
        hint: 'Atividade, check ou treino — qualquer ação válida planta a sequência.',
      };
    case 'risk':
      return {
        kicker: 'Quase virando o dia',
        title: 'Ainda dá para garantir a sequência.',
        hint: 'Uma ação válida hoje mantém o ritmo. Frozen protege se você tiver.',
      };
    case 'first_action':
      return {
        kicker: 'Primeiro passo',
        title: treinoHoje ? 'Treino registrado hoje.' : 'Você já começou o dia.',
        hint: `Dia Ativo em andamento — o pool de atividades segue à parte (até ${activityCap} XP).`,
      };
    case 'progressing':
      return {
        kicker: 'Em movimento',
        title:
          actionsDone === 1
            ? '1 ação concluída hoje.'
            : `${actionsDone} ações concluídas hoje.`,
        hint: treinoHoje
          ? 'Treino fora do pool de atividades. Continue quando fizer sentido.'
          : `Meta de atividades: ${activityXp}/${activityCap} XP · libera o Presente Diário.`,
      };
    case 'meta_full':
      return {
        kicker: 'Metas de Atividade',
        title: giftReady ? 'Presente Diário liberado.' : 'Pool de atividades completo.',
        hint: giftReady
          ? 'Resgate o presente quando quiser. Treinos e missões continuam fora deste teto.'
          : 'Presente já resgatado. Treinos e missões continuam fora deste teto.',
      };
    case 'secured':
    default:
      return {
        kicker: 'Dia ativo garantido',
        title:
          actionsDone > 0
            ? `${actionsDone} ação${actionsDone === 1 ? '' : 'ões'} · sequência segura.`
            : 'Sequência do dia garantida.',
        hint:
          activityXp > 0
            ? `Meta de atividades: ${activityXp}/${activityCap} XP · Presente Diário ao completar.`
            : 'Pode seguir no seu ritmo — a sequência está segura.',
      };
  }
}

export function DaySummary({
  diaAtivo,
  streak,
  xpHoje,
  day,
}: {
  diaAtivo: boolean;
  streak: number;
  xpHoje: number;
  day?: DaySnapshot | null;
}) {
  const [hour, setHour] = useState(() => getHourSaoPaulo());
  useEffect(() => {
    const tick = () => setHour(getHourSaoPaulo());
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const actionsDone = useMemo(() => countDaySummaryActions(day), [day]);
  const activityActions = useMemo(() => countUniqueCompletedActivities(day), [day]);

  const activityXp = day?.activity_xp_hoje ?? 0;
  const activityCap = day?.activity_xp_cap ?? 250;
  const treinoHoje = Boolean(day?.treino_hoje);
  const giftReady = Boolean(day?.daily_gift_ready);

  const tone = useMemo(
    () =>
      resolveTone({
        diaAtivo,
        hour,
        actionsDone,
        treinoHoje,
        activityXp,
        activityCap,
      }),
    [actionsDone, activityCap, activityXp, diaAtivo, hour, treinoHoje],
  );
  const copy = buildCopy(tone, actionsDone, treinoHoje, giftReady, activityXp, activityCap);

  return (
    <section className={`day-summary glass-card day-summary--${tone}`} aria-live="polite">
      <div className="day-summary__ambient" aria-hidden />
      <p className="day-summary__kicker">{copy.kicker}</p>
      <h2 className="day-summary__title">{copy.title}</h2>
      <p className="day-summary__meta">
        Sequência {streak} · {xpHoje} XP hoje
      </p>
      {(actionsDone > 0 || treinoHoje || activityXp > 0) && (
        <ul className="day-summary__chips" aria-label="Resumo do dia">
          {activityActions > 0 ? (
            <li>
              <ListChecks size={12} aria-hidden />
              {activityActions} ação{activityActions === 1 ? '' : 'ões'}
            </li>
          ) : null}
          {treinoHoje ? (
            <li>
              <Dumbbell size={12} aria-hidden />
              Treino
            </li>
          ) : null}
          {activityXp > 0 ? (
            <li>
              <Sparkles size={12} aria-hidden />
              {activityXp}/{activityCap} meta
            </li>
          ) : null}
        </ul>
      )}
      <p className="day-summary__hint">{copy.hint}</p>
    </section>
  );
}
