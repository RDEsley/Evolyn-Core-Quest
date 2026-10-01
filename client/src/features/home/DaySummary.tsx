import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, Flame, Gift, Moon, Sprout, Sun, TrendingUp, Zap } from 'lucide-react';
import { countDaySummaryActions } from '@shared/home/day-summary-actions';
import { getHourSaoPaulo } from '@shared/utils/timezone';
import { ACTIVITY_META_POINTS_TARGET } from '@shared/economy/activity-xp';
import type { DaySnapshot } from '@/lib/api/day';
import { playClick } from '@/lib/sounds';

type DaySummaryTone = 'morning' | 'pending' | 'risk' | 'first_action' | 'progressing' | 'secured' | 'meta_full';

const TONE_ICON = {
  morning: Sun,
  pending: Sprout,
  risk: Moon,
  first_action: Sprout,
  progressing: TrendingUp,
  secured: CheckCircle2,
  meta_full: Gift,
} as const;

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
): { kicker: string; title: string; hint: string } {
  switch (tone) {
    case 'morning':
      return {
        kicker: 'Bom dia',
        title: 'Comece com um pequeno passo.',
        hint: 'Uma atividade, um treino ou uma refeição registrada já conta para o Dia Ativo.',
      };
    case 'pending':
      return {
        kicker: 'No seu ritmo',
        title: 'Seu próximo passo está aqui.',
        hint: 'Escolha algo que cabe no seu dia. Uma ação válida mantém a sequência.',
      };
    case 'risk':
      return {
        kicker: 'Quase virando o dia',
        title: 'Ainda dá tempo de cuidar do seu dia.',
        hint: 'Uma pequena ação hoje já garante o Dia Ativo.',
      };
    case 'first_action':
      return {
        kicker: 'Primeiro passo',
        title: treinoHoje ? 'Treino registrado. Bom começo!' : 'Você já deu o primeiro passo.',
        hint: 'A sequência está segura. Continue quando fizer sentido.',
      };
    case 'progressing':
      return {
        kicker: 'Em movimento',
        title: actionsDone === 1 ? '1 ação concluída hoje.' : `${actionsDone} ações concluídas hoje.`,
        hint: treinoHoje
          ? 'Treino registrado. Continue quando fizer sentido.'
          : 'Cada atividade e Nota Rápida aproxima você do Presente Diário.',
      };
    case 'meta_full':
      return {
        kicker: 'Meta de Atividade',
        title: giftReady ? 'Seu Presente Diário está pronto.' : 'Meta de Atividade completa!',
        hint: giftReady
          ? 'Você completou os pontos de hoje. Abra seu presente nas Atividades.'
          : 'Seu progresso de hoje está completo. Amanhã tem mais.',
      };
    case 'secured':
    default:
      return {
        kicker: 'Dia ativo garantido',
        title: actionsDone > 0
          ? `${actionsDone} ${actionsDone === 1 ? 'ação concluída' : 'ações concluídas'} · sequência segura.`
          : 'Sequência do dia garantida.',
        hint: activityPoints > 0
          ? 'Continue somando pontos para liberar o Presente Diário.'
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
  const copy = buildCopy(tone, actionsDone, treinoHoje, giftReady, activityPoints);
  const ToneIcon = TONE_ICON[tone];
  const nextAction = day?.next_up.find((entry) => entry.kind !== 'rest' && entry.kind !== 'review');
  const action = giftReady
    ? { href: '/atividades?focus=presente-diario', label: 'Abrir presente' }
    : nextAction
      ? { href: nextAction.href, label: nextAction.cta || 'Próximo passo' }
      : { href: '/atividades', label: 'Ver atividades' };

  return (
    <section className={`day-summary glass-card day-summary--${tone}`} aria-live="polite">
      <div className="day-summary__ambient" aria-hidden />
      <div className="day-summary__heading">
        <span className="day-summary__mark" aria-hidden><ToneIcon size={19} strokeWidth={2.3} /></span>
        <p className="day-summary__kicker">{copy.kicker}</p>
      </div>
      <h2 className="day-summary__title">{copy.title}</h2>
      <p className="day-summary__hint">{copy.hint}</p>
      <div className="day-summary__footer">
        <div className="day-summary__meta">
          <span><Flame size={13} aria-hidden />{streak} {streak === 1 ? 'dia' : 'dias'} de sequência</span>
          <span><Zap size={13} aria-hidden />{xpHoje} XP hoje</span>
        </div>
        <Link className="day-summary__action" to={action.href} onClick={() => playClick()}>
          {action.label}<ChevronRight size={15} aria-hidden />
        </Link>
      </div>
      {activityPoints > 0 && (
        <p className="day-summary__points">Meta de Atividade <strong>{Math.min(activityTarget, activityPoints)}/{activityTarget} pontos</strong></p>
      )}
    </section>
  );
}
