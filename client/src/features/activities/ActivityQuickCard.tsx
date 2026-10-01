import { useEffect, useRef, useState } from 'react';
import { Archive, Check, Info } from 'lucide-react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { ACHIEVEMENT_ICON_COMPONENTS } from '@/components/gamification/achievement-icons';
import { actionHaptic } from '@/lib/platform/native-runtime';
import { playClick } from '@/lib/sounds';
import { markActivitySwipeHintDone, shouldPlayActivitySwipeHint } from '@/lib/activity-swipe-hint';
import type { AchievementIcon } from '@/types';
import type { ActivityOccurrence } from '@shared/activities';
import { captureXpOrigin, type XpEarnedOriginRect } from '@/lib/xp-orbs';
import {
  acquireActivityCompletionLock,
  isActivityCompletionLocked,
  releaseActivityCompletionLock,
} from '@/lib/activity-completion-lock';

/** Coreografia visual (não bloqueia a mutation). */
const STRIKE_MS = 620;
const REDUCED_STRIKE_MS = 80;
/** Micro-lock de interação nos outros cards — independente de XP/meta. */
const INTERACTION_LOCK_MS = 320;
const REDUCED_INTERACTION_LOCK_MS = 120;
const EXIT_CLEAR_MS = 280;
const REDUCED_EXIT_CLEAR_MS = 40;

type CompletePhase = 'idle' | 'striking' | 'checked' | 'rewarding' | 'settling';

const detailsSuppressedUntil = new Map<string, number>();

function suppressDetails(key: string): void {
  const until = Date.now() + 800;
  detailsSuppressedUntil.set(key, until);
  window.setTimeout(() => {
    if (detailsSuppressedUntil.get(key) === until) detailsSuppressedUntil.delete(key);
  }, 850);
}

export function ActivityQuickCard({
  occurrence,
  busy,
  playHint,
  onComplete,
  onArchive,
  onDetails,
  onHintConsumed,
  xpLabel,
  metaPointsLabel,
  completionLocked,
  interactionLocked,
}: {
  occurrence: ActivityOccurrence;
  busy?: boolean;
  /** Primeiro card elegível pode receber a micro-dica. */
  playHint?: boolean;
  xpLabel?: string | null;
  metaPointsLabel?: string | null;
  /** Não pode iniciar nova conclusão (lock global curto). */
  completionLocked?: boolean;
  /** Outro card está concluindo — dim visual + aria-disabled. */
  interactionLocked?: boolean;
  onComplete: (origin?: XpEarnedOriginRect | null) => void;
  onArchive: () => void;
  onDetails: () => void;
  onHintConsumed?: () => void;
}) {
  const Icon = ACHIEVEMENT_ICON_COMPONENTS[occurrence.icon as AchievementIcon] ?? ACHIEVEMENT_ICON_COMPONENTS.star;
  const done = occurrence.status === 'done';
  const reduceMotion = Boolean(useReducedMotion());
  const containerRef = useRef<HTMLElement>(null);
  const checkRef = useRef<HTMLButtonElement>(null);
  const [exiting, setExiting] = useState<'complete' | 'archive' | null>(null);
  const [phase, setPhase] = useState<CompletePhase>('idle');
  const [rollback, setRollback] = useState(false);
  const hintPlayed = useRef(false);
  const userInterrupted = useRef(false);
  const actionPending = useRef(false);
  const phaseTimers = useRef<number[]>([]);
  const lockTimerRef = useRef<number | null>(null);
  const heldLock = useRef(false);
  const sawBusyForComplete = useRef(false);
  const occurrenceKey = `${occurrence.activity_id}:${occurrence.occurrence_key}`;

  const x = useMotionValue(0);
  const completeOpacity = useTransform(x, [0, 56, 110], [0, 0.55, 1]);
  const completeShift = useTransform(x, [0, 56, 110], [10, 4, 0]);
  const archiveOpacity = useTransform(x, [0, -56, -110], [0, 0.55, 1]);
  const archiveShift = useTransform(x, [0, -56, -110], [-10, -4, 0]);

  const blocked = Boolean(completionLocked || interactionLocked);
  const canSwipe = !done && !busy && !exiting && !blocked && phase === 'idle';

  const clearPhaseTimers = () => {
    for (const id of phaseTimers.current) window.clearTimeout(id);
    phaseTimers.current = [];
  };

  const releaseHeldLock = () => {
    if (!heldLock.current) return;
    heldLock.current = false;
    releaseActivityCompletionLock();
  };

  useEffect(() => {
    if (!playHint || !canSwipe || reduceMotion || hintPlayed.current) return;
    if (!shouldPlayActivitySwipeHint()) return;
    hintPlayed.current = true;
    let cancelled = false;
    const run = async () => {
      await new Promise((r) => window.setTimeout(r, 450));
      if (cancelled || userInterrupted.current) return;
      await animate(x, 52, { type: 'spring', stiffness: 280, damping: 22 });
      if (cancelled || userInterrupted.current) {
        void animate(x, 0, { type: 'spring', stiffness: 420, damping: 28 });
        return;
      }
      await animate(x, 0, { type: 'spring', stiffness: 320, damping: 24 });
      onHintConsumed?.();
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [canSwipe, onHintConsumed, playHint, reduceMotion, x]);

  useEffect(
    () => () => {
      clearPhaseTimers();
      // O timer curto do lock sobrevive ao unmount do card; liberar aqui faria
      // uma resposta muito rápida encurtar a proteção abaixo de 200–400 ms.
      if (heldLock.current && lockTimerRef.current == null) releaseHeldLock();
    },
    [],
  );

  const commitComplete = (originEl?: Element | null) => {
    if (actionPending.current || blocked || isActivityCompletionLocked()) return;
    if (!acquireActivityCompletionLock(occurrenceKey)) return;
    heldLock.current = true;
    actionPending.current = true;
    sawBusyForComplete.current = false;
    suppressDetails(occurrenceKey);
    clearPhaseTimers();
    setExiting('complete');
    // Check reage no mesmo turno; strike/sheen seguem em paralelo.
    setPhase('checked');
    markActivitySwipeHintDone();
    void actionHaptic();
    const origin = captureXpOrigin(originEl ?? checkRef.current ?? containerRef.current);
    // Mutation no mesmo turno da interação — coreografia NÃO atrasa a request.
    onComplete(origin);
    void animate(x, [x.get(), 96, 0], {
      duration: reduceMotion ? 0.01 : 0.58,
      ease: [0.16, 1, 0.3, 1],
    });

    const lockMs = reduceMotion ? REDUCED_INTERACTION_LOCK_MS : INTERACTION_LOCK_MS;
    const strikeMs = reduceMotion ? REDUCED_STRIKE_MS : STRIKE_MS;

    lockTimerRef.current = window.setTimeout(() => {
      lockTimerRef.current = null;
      releaseHeldLock();
    }, lockMs);
    phaseTimers.current.push(
      window.setTimeout(() => {
        setPhase((current) => (current === 'idle' ? current : 'rewarding'));
      }, strikeMs),
    );
  };

  const commitArchive = () => {
    if (actionPending.current) return;
    actionPending.current = true;
    const width = containerRef.current?.offsetWidth ?? 320;
    setExiting('archive');
    markActivitySwipeHintDone();
    void actionHaptic();
    onArchive();
    void animate(x, -width, {
      type: 'spring',
      stiffness: 380,
      damping: 32,
    });
  };

  const openDetails = () => {
    if (Date.now() < (detailsSuppressedUntil.get(occurrenceKey) ?? 0)) return;
    detailsSuppressedUntil.delete(occurrenceKey);
    onDetails();
  };

  useEffect(() => {
    if (!busy && !exiting) actionPending.current = false;
  }, [busy, exiting]);

  useEffect(() => {
    if (exiting === 'complete' && busy) sawBusyForComplete.current = true;
  }, [busy, exiting]);

  // Rollback: API falhou e o status não ficou done (só após busy ter sido observado).
  useEffect(() => {
    if (exiting !== 'complete') return;
    if (busy) return;
    if (!sawBusyForComplete.current) return;
    if (occurrence.status === 'done') return;
    sawBusyForComplete.current = false;
    clearPhaseTimers();
    setExiting(null);
    setPhase('idle');
    setRollback(true);
    void animate(x, 0, { type: 'spring', stiffness: 420, damping: 30 });
    const timer = window.setTimeout(() => setRollback(false), 520);
    return () => window.clearTimeout(timer);
  }, [busy, exiting, occurrence.status, x]);

  // Sucesso: limpa estado local sem prender o lock em voos de XP/meta.
  useEffect(() => {
    if (!done || busy || exiting !== 'complete') return;
    sawBusyForComplete.current = false;
    setPhase('settling');
    const clearMs = reduceMotion ? REDUCED_EXIT_CLEAR_MS : EXIT_CLEAR_MS;
    const timer = window.setTimeout(() => {
      x.set(0);
      setExiting(null);
      setPhase('idle');
    }, clearMs);
    return () => window.clearTimeout(timer);
  }, [busy, done, exiting, reduceMotion, x]);

  const showStrike =
    phase === 'striking' || phase === 'checked' || phase === 'rewarding' || phase === 'settling' || done;
  const showBurst = phase === 'checked' || phase === 'rewarding' || phase === 'settling';
  const showCheckDone = showBurst || (exiting === 'complete' && phase !== 'striking' && phase !== 'idle');

  return (
    <motion.article
      ref={containerRef}
      layout="position"
      transition={{
        layout: {
          type: 'spring',
          stiffness: 330,
          damping: 27,
          mass: 0.82,
          delay: phase === 'settling' && !reduceMotion ? 0.12 : 0,
        },
      }}
      className={`activity-quick-card${done ? ' activity-quick-card--done' : ''}${exiting ? ` activity-quick-card--exit-${exiting}` : ''}${showBurst ? ' activity-quick-card--burst' : ''}${phase === 'striking' ? ' activity-quick-card--striking' : ''}${rollback ? ' activity-quick-card--rollback' : ''}${interactionLocked ? ' activity-quick-card--interaction-locked' : ''}`}
      data-no-nav-swipe
      data-complete-phase={phase}
      aria-disabled={interactionLocked || undefined}
    >
      {canSwipe && (
        <>
          <motion.div
            aria-hidden
            className="activity-quick-card__reveal activity-quick-card__reveal--complete"
            style={{ opacity: completeOpacity }}
          >
            <motion.span style={{ x: completeShift }} className="activity-quick-card__reveal-inner">
              <Check size={20} strokeWidth={3} />
              <span>Concluir</span>
            </motion.span>
          </motion.div>
          <motion.div
            aria-hidden
            className="activity-quick-card__reveal activity-quick-card__reveal--archive"
            style={{ opacity: archiveOpacity }}
          >
            <motion.span style={{ x: archiveShift }} className="activity-quick-card__reveal-inner">
              <Archive size={18} strokeWidth={2.4} />
              <span>Remover</span>
            </motion.span>
          </motion.div>
        </>
      )}

      <motion.div
        className="activity-quick-card__surface"
        style={{ x }}
        drag={canSwipe ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: -140, right: 140 }}
        dragElastic={0.22}
        onPointerDown={() => {
          userInterrupted.current = true;
        }}
        onDragStart={() => {
          userInterrupted.current = true;
          suppressDetails(occurrenceKey);
        }}
        onDragEnd={(_event, info) => {
          const width = containerRef.current?.offsetWidth ?? 320;
          const completeOk = info.offset.x > width * 0.38 || (info.velocity.x > 520 && info.offset.x > width * 0.18);
          const archiveOk = info.offset.x < -width * 0.38 || (info.velocity.x < -520 && info.offset.x < -width * 0.18);
          if (completeOk) {
            commitComplete(checkRef.current ?? containerRef.current);
            return;
          }
          if (archiveOk) {
            commitArchive();
            return;
          }
          void animate(x, 0, { type: 'spring', stiffness: 480, damping: 34 });
        }}
      >
        {!done ? (
          <button
            ref={checkRef}
            type="button"
            className={`activity-quick-card__check${showCheckDone ? ' activity-quick-card__check--done' : ''}`}
            aria-label={`Concluir ${occurrence.name}`}
            disabled={busy || Boolean(exiting) || blocked}
            onClick={() => commitComplete(checkRef.current)}
          >
            {showCheckDone ? <Check size={18} strokeWidth={3} /> : <Icon size={18} />}
          </button>
        ) : null}
        <button
          type="button"
          className="activity-quick-card__body"
          onClick={() => { playClick(); openDetails(); }}
          aria-label={`Detalhes de ${occurrence.name}`}
          disabled={interactionLocked}
        >
          <span className="activity-quick-card__title-row">
            <span className="activity-quick-card__title">
              <strong>{occurrence.name}</strong>
              {showStrike ? <span className="activity-quick-card__strike" aria-hidden /> : null}
            </span>
            {xpLabel || metaPointsLabel ? (
              <span className="activity-quick-card__rewards" aria-label={`Recompensa ${[xpLabel, metaPointsLabel].filter(Boolean).join(' e ')}`}>
                {xpLabel ? <span className="activity-quick-card__xp">{xpLabel}</span> : null}
                {metaPointsLabel ? <span className="activity-quick-card__points">{metaPointsLabel}</span> : null}
              </span>
            ) : null}
          </span>
          <small>
            {occurrence.not_planned_today
              ? 'Fora de hoje'
              : occurrence.scheduled_times?.length
                ? occurrence.scheduled_times.join(' · ')
                : 'Qualquer horário'}
          </small>
        </button>
        {done ? (
          <span className="activity-quick-card__done-mark" role="status" aria-label={`${occurrence.name} concluída`}>
            <Check size={15} strokeWidth={3.2} aria-hidden />
          </span>
        ) : null}
        {!done && (
          <button
            type="button"
            className="activity-quick-card__details"
            onClick={() => { playClick(); openDetails(); }}
            aria-label="Detalhes da atividade"
            disabled={interactionLocked}
          >
            <Info size={18} strokeWidth={2.4} aria-hidden />
          </button>
        )}
      </motion.div>
    </motion.article>
  );
}
