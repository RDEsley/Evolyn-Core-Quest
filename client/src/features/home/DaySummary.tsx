import { useEffect, useMemo, useState } from 'react';
import { Dumbbell, ListChecks, Sparkles } from 'lucide-react';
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

function countDoneOccurrences(day: DaySnapshot | null | undefined): number {
  if (!day?.occurrences) return 0;
  return day.occurrences.filter((item) => item.status === 'done').length;
}

function countRoutineProgress(day: DaySnapshot | null | undefined): number {
  if (!day?.routines) return 0;
  return day.routines.reduce((sum, routine) => sum + (routine.items_done ?? 0), 0);
}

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

function buildCopy(tone: DaySummaryTone, actionsDone: number, treinoHoje: boolean): {
  kicker: string;
  title: string;
  hint: string;
} {
  switch (tone) {
    case 'morning':
      return {
        kicker: 'Bom dia',
        title: 'O dia ainda está aberto.',
        hint: 'Uma ação válida já planta a sequência.',
      };
    case 'pending':
      return {
        kicker: 'Ainda dá tempo',
        title: 'Nenhuma ação registrada ainda.',
        hint: 'Treino, atividade ou rotina — qualquer uma conta.',
      };
    case 'risk':
      return {
        kicker: 'Quase virando o dia',
        title: 'Ainda dá para garantir a sequência.',
        hint: 'Uma ação válida hoje mantém o ritmo.',
      };
    case 'first_action':
      return {
        kicker: 'Primeiro passo',
        title: treinoHoje ? 'Treino registrado hoje.' : 'Você já começou o dia.',
        hint: 'Pode seguir no seu ritmo — o progresso está contando.',
      };
    case 'progressing':
      return {
        kicker: 'Em movimento',
        title:
          actionsDone === 1
            ? '1 ação concluída hoje.'
            : `${actionsDone} ações concluídas hoje.`,
        hint: treinoHoje ? 'Treino incluso no dia.' : 'Continue quando fizer sentido.',
      };
    case 'meta_full':
      return {
        kicker: 'Meta de atividades',
        title: 'Pool diário completo.',
        hint: 'Presente do dia disponível se ainda não resgatou.',
      };
    case 'secured':
    default:
      return {
        kicker: 'Dia ativo garantido',
        title:
          actionsDone > 0
            ? `${actionsDone} ação${actionsDone === 1 ? '' : 'ões'} · sequência segura.`
            : 'Sequência do dia garantida.',
        hint: 'Pode seguir no seu ritmo.',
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

  const actionsDone = useMemo(() => {
    const occ = countDoneOccurrences(day);
    const routineItems = countRoutineProgress(day);
    const workout = day?.treino_hoje ? 1 : 0;
    return occ + routineItems + workout;
  }, [day]);

  const activityXp = day?.activity_xp_hoje ?? 0;
  const activityCap = day?.activity_xp_cap ?? 250;
  const treinoHoje = Boolean(day?.treino_hoje);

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
  const copy = buildCopy(tone, actionsDone, treinoHoje);

  return (
    <section className={`day-summary day-summary--${tone}`} aria-live="polite">
      <div className="day-summary__ambient" aria-hidden />
      <p className="day-summary__kicker">{copy.kicker}</p>
      <h2 className="day-summary__title">{copy.title}</h2>
      <p className="day-summary__meta">
        Sequência {streak} · {xpHoje} XP hoje
      </p>
      {(actionsDone > 0 || treinoHoje || activityXp > 0) && (
        <ul className="day-summary__chips" aria-label="Resumo do dia">
          {actionsDone > 0 ? (
            <li>
              <ListChecks size={12} aria-hidden />
              {actionsDone} ação{actionsDone === 1 ? '' : 'ões'}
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
