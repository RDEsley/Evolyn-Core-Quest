import { useEffect, useMemo, useState } from 'react';
import { countDaySummaryActions } from '@shared/home/day-summary-actions';
import { getHourSaoPaulo } from '@shared/utils/timezone';
import { ACTIVITY_META_POINTS_TARGET } from '@shared/economy/activity-xp';
import type { DaySnapshot } from '@/lib/api/day';

type DaySummaryTone = 'morning' | 'pending' | 'risk' | 'first_action' | 'progressing' | 'secured' | 'meta_full';

function resolveTone(input: {
  diaAtivo: boolean;
  hour: number;
  actionsDone: number;
  treinoHoje: boolean;
  activityPoints: number;
  activityTarget: number;
}): DaySummaryTone {
  const { diaAtivo, hour, actionsDone, treinoHoje, activityPoints, activityTarget } = input;
  if (activityTarget > 0 && activityPoints >= activityTarget) return 'meta_full';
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
  activityPoints: number,
  activityTarget: number,
): { kicker: string; title: string; hint: string } {
  switch (tone) {
    case 'morning':
      return {
        kicker: 'Bom dia',
        title: 'O dia ainda está aberto.',
        hint: 'Uma atividade, Nota Rápida ou treino válido já garante o Dia Ativo.',
      };
    case 'pending':
      return {
        kicker: 'Ainda dá tempo',
        title: 'Nenhuma ação registrada ainda.',
        hint: 'Atividade, Nota Rápida ou treino — qualquer ação válida planta a sequência.',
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
        hint: 'Dia Ativo em andamento. A Meta de Atividade segue separada do XP.',
      };
    case 'progressing':
      return {
        kicker: 'Em movimento',
        title: actionsDone === 1 ? '1 ação concluída hoje.' : `${actionsDone} ações concluídas hoje.`,
        hint: treinoHoje
          ? 'Treino registrado. Continue quando fizer sentido.'
          : `Meta de Atividade: ${activityPoints}/${activityTarget} pontos · libera o Presente Diário.`,
      };
    case 'meta_full':
      return {
        kicker: 'Meta de Atividade',
        title: giftReady ? 'Presente Diário liberado.' : 'Meta de Atividade completa.',
        hint: giftReady
          ? 'Resgate o presente quando quiser. XP é contabilizado à parte.'
          : 'Presente já resgatado hoje. XP é contabilizado à parte.',
      };
    case 'secured':
    default:
      return {
        kicker: 'Dia ativo garantido',
        title: actionsDone > 0
          ? `${actionsDone} ação${actionsDone === 1 ? '' : 'ões'} · sequência segura.`
          : 'Sequência do dia garantida.',
        hint: activityPoints > 0
          ? `Meta de Atividade: ${activityPoints}/${activityTarget} pontos · Presente Diário ao completar.`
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
  const activityPoints = day?.activity_points_today ?? 0;
  const activityTarget = day?.activity_points_target ?? ACTIVITY_META_POINTS_TARGET;
  const treinoHoje = Boolean(day?.treino_hoje);
  const giftReady = Boolean(day?.daily_gift_ready);
  const tone = useMemo(
    () => resolveTone({ diaAtivo, hour, actionsDone, treinoHoje, activityPoints, activityTarget }),
    [actionsDone, activityPoints, activityTarget, diaAtivo, hour, treinoHoje],
  );
  const copy = buildCopy(tone, actionsDone, treinoHoje, giftReady, activityPoints, activityTarget);

  return (
    <section className={`day-summary glass-card day-summary--${tone}`} aria-live="polite">
      <div className="day-summary__ambient" aria-hidden />
      <p className="day-summary__kicker">{copy.kicker}</p>
      <h2 className="day-summary__title">{copy.title}</h2>
      <p className="day-summary__meta">Sequência {streak} · {xpHoje} XP hoje</p>
      <p className="day-summary__hint">{copy.hint}</p>
    </section>
  );
}
