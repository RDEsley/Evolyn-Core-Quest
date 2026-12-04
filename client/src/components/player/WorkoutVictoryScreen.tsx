import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ChevronRight,
  Clock3,
  Dumbbell,
  Flame,
  Layers3,
  ListChecks,
  MessageSquare,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { CompletionCelebration } from '@/components/effects/CompletionCelebration';
import { GameButton } from '@/components/ui/GameButton';
import { Modal } from '@/components/ui/Modal';
import { MiniErrorBoundary } from '@/components/ui/MiniErrorBoundary';
import { LottieView } from '@/components/ui/LottieView';
import { ShareCardTrigger } from '@/components/share/ShareCardTrigger';
import { useApp } from '@/hooks/useApp';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { toLocalDateKey } from '@/lib/utils';
import { formatTime } from '@/lib/utils';
import { addDaysSaoPaulo, getWeekStartSaoPaulo } from '@shared/utils/timezone';
import { CURRENCY_NAME, type LevelUpCelebration as LevelUpData } from '@/types';
import type { XpBreakdown } from '@/types';
import { GameLeafIcon } from '@/components/ui/CurrencyIcon';
import { Broto } from '@/components/ui/Broto';
import { emitPetEvent } from '@/lib/pet-store';
import { Button } from '@/components/ui/Button';
import { CountUp } from '@/components/ui/CountUp';
import { normalizeWeeklyGoal } from '@shared/streak/weekly';
import '@/styles/ev-victory.css';

const DAY_LABELS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const CONFETTI_LOTTIE_URL = '/assets/Confetti.json';

function todayLabel(): string {
  return new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/** Confete da conclusão — some sozinho e não faz loop. */
function VictoryConfetti() {
  const data = useLottieAsset(CONFETTI_LOTTIE_URL);
  const reduceMotion = useReducedMotion();
  if (!data) return null;
  if (reduceMotion) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden>
      <LottieView data={data} loop={false} />
    </div>
  );
}

interface Props {
  workoutName: string;
  durationSeconds?: number;
  exerciseCount?: number;
  setCount?: number;
  performedExerciseCount?: number;
  performedSetCount?: number;
  xpGained: number;
  abdoriaGained: number;
  /** Atividades encadeadas depois do treino que também entraram nesse resumo. */
  atividadesConcluidas?: number;
  xpBreakdown: XpBreakdown | null;
  levelUpCelebration: LevelUpData | null;
  equippedEffectId: string;
  saving: boolean;
  saved: boolean;
  onFinish: () => void;
  onContinue: () => void;
  showRodadaModal: boolean;
  rodadaBusy: boolean;
  onRodadaKeep: () => void;
  onRodadaSwap: () => void;
  /** Nota pequena abaixo das recompensas (ex.: lembrete de calendário). */
  footnote?: ReactNode;
  /**
   * Primeiro treino válido do dia (servidor: `first_workout_today`).
   * Default `true` por segurança até a API expor o flag — evita UI compacta
   * prematura que esconderia streak/rewards.
   */
  firstWorkoutToday?: boolean;
  onFeedback?: (
    effort: 'easy' | 'adequate' | 'difficult' | null,
    painReported: boolean,
  ) => Promise<boolean>;
}

/**
 * Tela de treino concluído. Victory expandida no 1º treino do dia;
 * compacta nos extras (sem XP/Folhas/streak week vazios).
 */
export function WorkoutVictoryScreen({
  workoutName,
  durationSeconds,
  exerciseCount,
  setCount,
  performedExerciseCount,
  performedSetCount,
  xpGained,
  abdoriaGained,
  atividadesConcluidas,
  xpBreakdown,
  levelUpCelebration,
  equippedEffectId,
  saving,
  saved,
  onFinish,
  onContinue,
  showRodadaModal,
  rodadaBusy,
  onRodadaKeep,
  onRodadaSwap,
  footnote,
  firstWorkoutToday = true,
  onFeedback,
}: Props) {
  const { history, user, daySnapshot } = useApp();
  const reduceMotion = Boolean(useReducedMotion());
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackEffort, setFeedbackEffort] = useState<
    'easy' | 'adequate' | 'difficult' | null
  >(null);
  const [feedbackPain, setFeedbackPain] = useState<boolean | null>(null);
  const [feedbackSaved, setFeedbackSaved] = useState(false);
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const compact = saved && !firstWorkoutToday;

  // Treino salvo é marco: o pet comemora (os pagos fazem a apresentação deles).
  useEffect(() => {
    if (saved) emitPetEvent('milestone');
  }, [saved]);

  const week = useMemo(() => {
    const todayKey = toLocalDateKey(new Date());
    const monday = getWeekStartSaoPaulo();

    if (daySnapshot?.week?.length) {
      return daySnapshot.week.map((day, i) => ({
        key: day.day_key,
        label: DAY_LABELS[i] ?? DAY_LABELS[0],
        trained: day.active || (saved && day.day_key === todayKey),
        isToday: day.day_key === todayKey,
      }));
    }

    const trained = new Set<string>();
    for (const entry of history) trained.add(toLocalDateKey(entry.concluido_em));
    if (saved) trained.add(todayKey);
    return Array.from({ length: 7 }, (_, i) => {
      const key = addDaysSaoPaulo(monday, i);
      return { key, label: DAY_LABELS[i], trained: trained.has(key), isToday: key === todayKey };
    });
  }, [daySnapshot, history, saved]);

  const weeklyGoal = normalizeWeeklyGoal(user?.preferencias?.meta_semanal_dias);
  const activeDays = week.filter((day) => day.trained).length;
  const weekSecured = activeDays >= weeklyGoal;
  const weeksShown = user?.gamificacao?.semanas_atual ?? 0;

  const saveFeedback = async (
    effort: 'easy' | 'adequate' | 'difficult' | null,
    painReported: boolean,
  ) => {
    if (!onFeedback || feedbackSaving) return;
    setFeedbackSaving(true);
    try {
      setFeedbackSaved(await onFeedback(effort, painReported));
      setFeedbackEffort(effort);
      setFeedbackPain(painReported);
    } finally {
      setFeedbackSaving(false);
    }
  };

  const celebrate = saved && firstWorkoutToday;

  return (
    <div className="ev ev-bg game-app victory1 fixed inset-0 z-50" data-tone="treino">
      {celebrate && <CompletionCelebration effectId={equippedEffectId} />}
      {celebrate && (
        <MiniErrorBoundary>
          <VictoryConfetti />
        </MiniErrorBoundary>
      )}
      <motion.div
        initial={reduceMotion ? false : { scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', bounce: 0.35, duration: 0.45 }}
        className={`victory1__panel game-victory--summary${compact ? ' is-compact' : ''}`}
      >
        <header className="victory1__head">
          <Broto mood={saved ? 'party' : 'happy'} size={compact ? 72 : 104} reacts />
          <h2 className="victory1__title">TREINO CONCLUÍDO!</h2>
          <p className="victory1__name">{workoutName}</p>
          {levelUpCelebration && (
            <p className="ev-chip ev-chip--solid victory1__level" data-tone="xp" role="status">
              <TrendingUp size={15} aria-hidden /> Subiu para o nível {levelUpCelebration.level_novo}!
            </p>
          )}
        </header>

        {saved && durationSeconds != null && exerciseCount != null && setCount != null && (
          <div className="victory1__stats" aria-label="Resumo do treino">
            <span>
              <Clock3 size={16} aria-hidden />
              <strong>{formatTime(durationSeconds)}</strong>
              <small>tempo</small>
            </span>
            <span>
              <Dumbbell size={16} aria-hidden />
              <strong>{performedExerciseCount ?? exerciseCount}</strong>
              <small>
                exercícios{performedExerciseCount != null && performedExerciseCount !== exerciseCount ? ` de ${exerciseCount}` : ''}
              </small>
            </span>
            <span>
              <Layers3 size={16} aria-hidden />
              <strong>{performedSetCount ?? setCount}</strong>
              <small>
                séries{performedSetCount != null && performedSetCount !== setCount ? ` de ${setCount}` : ''}
              </small>
            </span>
          </div>
        )}

        {celebrate && (xpGained > 0 || abdoriaGained > 0 || !!atividadesConcluidas) && (
          <div className="victory1__rewards">
            {xpGained > 0 ? (
              <button
                type="button"
                className="victory1__reward"
                data-tone="xp"
                onClick={() => setShowBreakdown((v) => !v)}
                aria-expanded={xpBreakdown ? showBreakdown : undefined}
                aria-controls={xpBreakdown ? 'victory-xp-breakdown' : undefined}
              >
                <Zap size={18} aria-hidden />
                <span>+<CountUp value={xpGained} /> XP</span>
              </button>
            ) : null}
            {abdoriaGained > 0 && (
              <p className="victory1__reward" data-tone="brand">
                <GameLeafIcon size={18} aria-hidden />
                <span>+<CountUp value={abdoriaGained} /> {CURRENCY_NAME}</span>
              </p>
            )}
            {!!atividadesConcluidas && atividadesConcluidas > 0 && (
              <p className="victory1__reward" data-tone="rotina">
                <ListChecks size={16} aria-hidden /> +{atividadesConcluidas} na rotina
              </p>
            )}
            {xpBreakdown && showBreakdown ? (
              <ul id="victory-xp-breakdown" className="victory1__breakdown">
                {xpBreakdown.exercicios > 0 && <li>Exercícios +{xpBreakdown.exercicios}</li>}
                {xpBreakdown.exercicios === 0 && xpBreakdown.total_diario === 0 && (
                  <li>Faça pelo menos 3 exercícios para ganhar XP</li>
                )}
                {xpBreakdown.streak > 0 && <li>Sequência +{xpBreakdown.streak}</li>}
                {xpBreakdown.conquistas > 0 && <li>Conquistas +{xpBreakdown.conquistas}</li>}
              </ul>
            ) : null}
          </div>
        )}

        {celebrate && (
          <section className="victory1__week" aria-label="Sua semana">
            <p className="victory1__week-head">
              <Flame size={16} aria-hidden />
              <span>
                {weekSecured ? 'Semana garantida!' : `${activeDays} de ${weeklyGoal} dias ativos nesta semana`}
                {weeksShown > 0 ? <small> · {weeksShown} {weeksShown === 1 ? 'semana' : 'semanas'} seguidas</small> : null}
              </span>
            </p>
            <div className="victory1__days">
              {week.map((day, i) => (
                <div key={day.key} className="victory1__day">
                  <span aria-hidden>{day.label}</span>
                  <motion.i
                    className={`${day.trained ? 'is-on' : ''}${day.isToday ? ' is-today' : ''}`}
                    initial={day.isToday && !reduceMotion ? { scale: 0 } : false}
                    animate={{ scale: 1 }}
                    transition={reduceMotion ? { duration: 0 } : { type: 'spring', bounce: 0.6, delay: 0.3 + i * 0.04 }}
                    aria-label={day.trained ? 'Dia ativo' : 'Sem atividade'}
                  >
                    {day.trained ? <Flame size={14} aria-hidden /> : null}
                  </motion.i>
                </div>
              ))}
            </div>
          </section>
        )}

        {compact && <p className="victory1__note">Treino extra do dia · progresso registrado</p>}
        {saved && footnote && <p className="victory1__note">{footnote}</p>}

        <footer className="victory1__actions">
          {!saved ? (
            <Button size="lg" tone="treino" block onClick={onFinish} disabled={saving}>
              {saving ? 'Salvando...' : 'Concluir treino'}
            </Button>
          ) : (
            <>
              <Button size="lg" tone="brand" block onClick={onContinue}>
                Continuar <ChevronRight size={20} aria-hidden />
              </Button>
              <div className="victory1__secondary">
                {onFeedback && (
                  <button
                    type="button"
                    className="victory1__link"
                    onClick={() => setShowFeedback(true)}
                    aria-label="Avaliar esforço e dor do treino (opcional)"
                  >
                    <MessageSquare size={16} aria-hidden /> {feedbackSaved ? 'Avaliação salva' : 'Avaliar treino'}
                  </button>
                )}
                {firstWorkoutToday && (
                  <ShareCardTrigger
                    className="victory1__link"
                    user={user}
                    data={{
                      kind: 'workout',
                      workoutName,
                      dateLabel: todayLabel(),
                      xpGained,
                      leavesGained: abdoriaGained,
                      durationLabel: durationSeconds != null ? formatTime(durationSeconds) : undefined,
                      exerciseCount: exerciseCount ?? undefined,
                      setCount: setCount ?? undefined,
                      streakAtual: weeksShown || undefined,
                    }}
                  />
                )}
              </div>
            </>
          )}
        </footer>
      </motion.div>

      <Modal
        open={showFeedback}
        onClose={() => setShowFeedback(false)}
        labelledBy="victory-feedback-title"
        describedBy="victory-feedback-description"
        panelClassName="game-victory-feedback"
        disableDismiss={feedbackSaving}
      >
        <h3 id="victory-feedback-title" className="game-victory-feedback__title">Avaliar treino</h3>
        <div className="game-victory-feedback__questions">
          <fieldset>
            <legend>Como foi o esforço? (opcional)</legend>
            <div className="game-victory-feedback__choices">
              {([
                ['easy', 'Fácil'],
                ['adequate', 'Adequado'],
                ['difficult', 'Difícil'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  disabled={feedbackSaving}
                  aria-pressed={feedbackEffort === value}
                  onClick={() => void saveFeedback(value, feedbackPain === true)}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Sentiu dor durante o treino?</legend>
            <div className="game-victory-feedback__choices">
              <button
                type="button"
                disabled={feedbackSaving}
                aria-pressed={feedbackPain === false}
                onClick={() => void saveFeedback(feedbackEffort, false)}
              >Não</button>
              <button
                type="button"
                disabled={feedbackSaving}
                aria-pressed={feedbackPain === true}
                onClick={() => void saveFeedback(feedbackEffort, true)}
              >Sim</button>
            </div>
          </fieldset>
        </div>
        <p id="victory-feedback-description" className="game-victory-feedback__description">
          Esse registro ajuda a ajustar suas próximas sugestões; não é uma avaliação médica.
        </p>
        <p className="game-victory-feedback__status" role="status">
          {feedbackSaving ? 'Salvando...' : feedbackSaved ? 'Feedback salvo.' : 'Registro opcional.'}
        </p>
        <GameButton onClick={() => setShowFeedback(false)} disabled={feedbackSaving}>
          Voltar ao resumo
        </GameButton>
      </Modal>

      <Modal
        open={showRodadaModal}
        onClose={onRodadaKeep}
        variant="bare"
        panelClassName="w-full max-w-sm"
        labelledBy="rodada-completa-title"
        disableDismiss
      >
        <motion.div
          initial={reduceMotion ? false : { scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.2 }}
          className="ev ev-card ev-card--raised victory1__rodada"
        >
          <h3 id="rodada-completa-title" className="ev-title-md">
            Rodada completa!
          </h3>
          <p className="ev-text-2">
            Você completou todos os ciclos ativos. Quer um novo set de treinos?
          </p>
          <div className="victory1__rodada-actions">
            <Button tone="brand" block onClick={onRodadaKeep} disabled={rodadaBusy}>
              Manter
            </Button>
            <Button variant="soft" block onClick={onRodadaSwap} disabled={rodadaBusy}>
              {rodadaBusy ? 'Trocando…' : 'Trocar treinos'}
            </Button>
          </div>
        </motion.div>
      </Modal>
    </div>
  );
}
