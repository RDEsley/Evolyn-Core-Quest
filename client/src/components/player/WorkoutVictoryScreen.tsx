import { useMemo, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ChevronRight,
  Clock3,
  Dumbbell,
  Flame,
  Layers3,
  ListChecks,
  MessageSquare,
  Snowflake,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { CompletionCelebration } from '@/components/effects/CompletionCelebration';
import { AnimatedBackground } from '@/components/ui/AnimatedBackground';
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
  streakCelebration: number | null;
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
  streakCelebration,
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
  const { history, stats, user, daySnapshot } = useApp();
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

  const week = useMemo(() => {
    const todayKey = toLocalDateKey(new Date());
    const monday = getWeekStartSaoPaulo();
    const frozen = new Set(user?.gamificacao?.streak_congelamentos ?? []);

    if (daySnapshot?.week?.length) {
      return daySnapshot.week.map((day, i) => ({
        key: day.day_key,
        label: DAY_LABELS[i] ?? DAY_LABELS[0],
        trained: day.active || (saved && day.day_key === todayKey),
        frozen: !day.active && day.frozen,
        isToday: day.day_key === todayKey,
        isFuture: day.day_key > todayKey,
      }));
    }

    const trained = new Set<string>();
    for (const entry of history) trained.add(toLocalDateKey(entry.concluido_em));
    if (saved) trained.add(todayKey);
    return Array.from({ length: 7 }, (_, i) => {
      const key = addDaysSaoPaulo(monday, i);
      return {
        key,
        label: DAY_LABELS[i],
        trained: trained.has(key),
        frozen: !trained.has(key) && frozen.has(key),
        isToday: key === todayKey,
        isFuture: key > todayKey,
      };
    });
  }, [daySnapshot, history, saved, user?.gamificacao?.streak_congelamentos]);

  const streakShown = streakCelebration ?? stats?.streak_atual ?? 0;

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

  return (
    <div className="game-app game-victory-screen fixed inset-0 z-50">
      <AnimatedBackground variant="app" />
      {saved && firstWorkoutToday && <CompletionCelebration effectId={equippedEffectId} />}
      {saved && firstWorkoutToday && (
        <MiniErrorBoundary>
          <VictoryConfetti />
        </MiniErrorBoundary>
      )}
      <motion.div
        initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.2 }}
        className={`game-victory game-victory--summary relative z-10${compact ? ' game-victory--compact' : ''}`}
      >
        <header className="game-victory__header">
          <h2 className="game-victory__title">TREINO CONCLUÍDO!</h2>
          <p className="game-victory__workout-name">{workoutName}</p>
          {levelUpCelebration && (
            <p className="game-victory__level" role="status">
              <TrendingUp size={16} aria-hidden /> Subiu para o nível {levelUpCelebration.level_novo}!
            </p>
          )}
        </header>

        <div className="game-victory__body">
          {saved && durationSeconds != null && exerciseCount != null && setCount != null && (
            <div className="game-victory__session-stats" aria-label="Resumo do treino">
              <span>
                <Clock3 size={15} aria-hidden />
                <strong>{formatTime(durationSeconds)}</strong>
                <small>tempo</small>
              </span>
              <span>
                <Dumbbell size={15} aria-hidden />
                <strong>{performedExerciseCount ?? exerciseCount}</strong>
                <small>
                  exercícios{exerciseCount != null && performedExerciseCount != null &&
                  performedExerciseCount !== exerciseCount
                    ? ` de ${exerciseCount}`
                    : ''}
                </small>
              </span>
              <span>
                <Layers3 size={15} aria-hidden />
                <strong>{performedSetCount ?? setCount}</strong>
                <small>
                  séries{setCount != null && performedSetCount != null && performedSetCount !== setCount
                    ? ` de ${setCount}`
                    : ''}
                </small>
              </span>
            </div>
          )}

          {saved && firstWorkoutToday && (
            <div className="game-victory-week">
              <p className="game-victory-week__streak">
                <Flame size={14} aria-hidden />
                {streakShown} dia{streakShown === 1 ? '' : 's'} de sequência
              </p>
              <div className="game-victory-week__days">
                {week.map((day, i) => (
                  <div key={day.key} className="game-victory-week__col">
                    <span className="game-victory-week__label" aria-hidden>
                      {day.label}
                    </span>
                    <motion.span
                      className={`game-victory-week__cell${
                        day.trained
                          ? ' game-victory-week__cell--fire'
                          : day.frozen
                            ? ' game-victory-week__cell--frozen'
                            : day.isFuture
                              ? ' game-victory-week__cell--future'
                              : ''
                      }${day.isToday ? ' game-victory-week__cell--today' : ''}`}
                      initial={day.isToday && !reduceMotion ? { scale: 0 } : false}
                      animate={{ scale: 1 }}
                      transition={reduceMotion ? { duration: 0 } : { type: 'spring', bounce: 0.6, delay: 0.3 + i * 0.04 }}
                      aria-label={
                        day.trained
                          ? 'Dia treinado'
                          : day.frozen
                            ? 'Dia congelado por Frozen Streak'
                            : 'Sem treino'
                      }
                    >
                      {day.trained ? (
                        <Flame size={15} aria-hidden />
                      ) : day.frozen ? (
                        <Snowflake size={14} aria-hidden />
                      ) : null}
                    </motion.span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {saved && firstWorkoutToday && (xpGained > 0 || abdoriaGained > 0 || atividadesConcluidas) && (
            <div className="game-victory__rewards">
              <div className="game-victory__xp-wrap">
                <button
                  type="button"
                  className="game-victory__xp game-victory__xp--interactive"
                  onClick={() => setShowBreakdown((v) => !v)}
                  aria-expanded={xpBreakdown ? showBreakdown : undefined}
                  aria-describedby={xpBreakdown ? 'victory-xp-breakdown' : undefined}
                >
                  <Zap size={14} aria-hidden /> +{xpGained} XP
                </button>
                {xpBreakdown && (
                  <ul
                    id="victory-xp-breakdown"
                    role="tooltip"
                    className={`game-victory__breakdown${showBreakdown ? ' game-victory__breakdown--visible' : ''}`}
                  >
                    {xpBreakdown.exercicios > 0 && <li>Exercícios +{xpBreakdown.exercicios}</li>}
                    {xpBreakdown.exercicios === 0 && xpBreakdown.total_diario === 0 && (
                      <li className="game-victory__breakdown-cap">
                        Mín. 3 exercícios para XP diário
                      </li>
                    )}
                    {xpBreakdown.streak > 0 && <li>Streak +{xpBreakdown.streak}</li>}
                    {xpBreakdown.conquistas > 0 && <li>Conquistas +{xpBreakdown.conquistas}</li>}
                    {xpBreakdown.total_bruto > xpBreakdown.aplicado && (
                      <li className="game-victory__breakdown-cap">
                        Máx. diário · +{xpBreakdown.aplicado}/{xpBreakdown.total_bruto} XP
                      </li>
                    )}
                  </ul>
                )}
              </div>
              {abdoriaGained > 0 && (
                <p className="game-victory__folhas">
                  <GameLeafIcon size={16} aria-hidden /> +{abdoriaGained} {CURRENCY_NAME}
                </p>
              )}
              {!!atividadesConcluidas && atividadesConcluidas > 0 && (
                <p className="game-victory__atividades">
                  <ListChecks size={13} aria-hidden /> +{atividadesConcluidas} atividade
                  {atividadesConcluidas === 1 ? '' : 's'} concluída
                  {atividadesConcluidas === 1 ? '' : 's'}
                </p>
              )}
            </div>
          )}

          {compact && (
            <p className="game-victory__extra-note">
              Treino extra do dia · progresso pessoal registrado
            </p>
          )}

          {saved && footnote && <p className="game-victory__footnote">{footnote}</p>}
        </div>

        <footer className={`game-victory__actions${saved && firstWorkoutToday ? ' game-victory__actions--first' : ''}`}>
          {!saved ? (
            <GameButton onClick={onFinish} size="lg" className="game-victory__finish" disabled={saving}>
              {saving ? 'Salvando...' : 'Concluir treino'}
            </GameButton>
          ) : (
            <>
              {onFeedback && (
                <GameButton
                  variant="secondary"
                  onClick={() => setShowFeedback(true)}
                  className="game-victory__feedback-button"
                  aria-label="Avaliar esforço e dor do treino (opcional)"
                >
                  <MessageSquare size={16} aria-hidden /> {feedbackSaved ? 'Avaliação salva' : 'Avaliar treino'}
                </GameButton>
              )}
              {firstWorkoutToday && (
                <ShareCardTrigger
                  className="game-victory__share-button"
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
                    streakAtual: streakShown || undefined,
                  }}
                />
              )}
              <GameButton
                onClick={onContinue}
                size="lg"
                className="game-victory__continue-button"
              >
                Continuar <ChevronRight size={18} />
              </GameButton>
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
          className="game-victory !p-6"
        >
          <h3 id="rodada-completa-title" className="game-victory__title !text-base">
            Rodada completa!
          </h3>
          <p className="mt-2 text-sm font-bold text-stone-600">
            Você completou todos os ciclos ativos. Quer um novo set de treinos?
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <GameButton onClick={onRodadaKeep} disabled={rodadaBusy}>
              Manter
            </GameButton>
            <GameButton variant="secondary" onClick={onRodadaSwap} disabled={rodadaBusy}>
              {rodadaBusy ? 'Trocando…' : 'Trocar treinos'}
            </GameButton>
          </div>
        </motion.div>
      </Modal>
    </div>
  );
}
