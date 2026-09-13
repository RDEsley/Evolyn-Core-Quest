import { useEffect, useRef, useState } from 'react';
import { Archive, Check, Info } from 'lucide-react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { ACHIEVEMENT_ICON_COMPONENTS } from '@/components/gamification/achievement-icons';
import { actionHaptic } from '@/lib/platform/native-runtime';
import { markActivitySwipeHintDone, shouldPlayActivitySwipeHint } from '@/lib/activity-swipe-hint';
import type { AchievementIcon } from '@/types';
import type { ActivityOccurrence } from '@shared/activities';
import { captureXpOrigin, type XpEarnedOriginRect } from '@/lib/xp-orbs';
import {
  acquireActivityCompletionLock,
  isActivityCompletionLocked,
  releaseActivityCompletionLock,
} from '@/lib/activity-completion-lock';
import { waitActivityRewardFlights } from '@/lib/activity-reward-settle';

const COMPLETE_RATIO = 0.38;
const ARCHIVE_RATIO = 0.38;
const VELOCITY = 520;
const detailsSuppressedUntil = new Map<string, number>();

/** Coreografia: strike → check → reward → settle (settle espera pousos reais). */
const STRIKE_MS = 620;
const CHECK_MS = 320;
const REDUCED_STRIKE_MS = 80;
const REDUCED_CHECK_MS = 40;

type CompletePhase = 'idle' | 'striking' | 'checked' | 'rewarding' | 'settling';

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
  completionLocked,
}: {
  occurrence: ActivityOccurrence;
  busy?: boolean;
  /** Primeiro card elegível pode receber a micro-dica. */
  playHint?: boolean;
  xpLabel?: string | null;
  completionLocked?: boolean;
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
  const heldLock = useRef(false);
  const settleAbort = useRef<AbortController | null>(null);
  const settlePromise = useRef<Promise<void> | null>(null);
  const settleStarted = useRef(false);
  const occurrenceKey = `${occurrence.activity_id}:${occurrence.occurrence_key}`;

  const x = useMotionValue(0);
  const completeOpacity = useTransform(x, [0, 56, 110], [0, 0.55, 1]);
  const completeShift = useTransform(x, [0, 56, 110], [10, 4, 0]);
  const archiveOpacity = useTransform(x, [0, -56, -110], [0, 0.55, 1]);
  const archiveShift = useTransform(x, [0, -56, -110], [-10, -4, 0]);

  const canSwipe = !done && !busy && !exiting && !completionLocked && phase === 'idle';

  const clearPhaseTimers = () => {
    for (const id of phaseTimers.current) window.clearTimeout(id);
    phaseTimers.current = [];
  };

  const abortSettleWait = () => {
    settleAbort.current?.abort();
    settleAbort.current = null;
    settlePromise.current = null;
    settleStarted.current = false;
  };

  const armRewardSettleWait = () => {
    abortSettleWait();
    const controller = new AbortController();
    settleAbort.current = controller;
    settlePromise.current = waitActivityRewardFlights({
      reduceMotion,
      signal: controller.signal,
    });
    return settlePromise.current;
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
      abortSettleWait();
      releaseHeldLock();
    },
    [],
  );

  const commitComplete = (originEl?: Element | null) => {
    if (actionPending.current || completionLocked || isActivityCompletionLocked()) return;
    if (!acquireActivityCompletionLock()) return;
    heldLock.current = true;
    actionPending.current = true;
    suppressDetails(occurrenceKey);
    clearPhaseTimers();
    setExiting('complete');
    setPhase('striking');
    markActivitySwipeHintDone();
    void actionHaptic();
    const origin = captureXpOrigin(originEl ?? checkRef.current ?? containerRef.current);
    void animate(x, [x.get(), 96, 0], {
      duration: reduceMotion ? 0.01 : 0.58,
      ease: [0.16, 1, 0.3, 1],
    });

    const strikeMs = reduceMotion ? REDUCED_STRIKE_MS : STRIKE_MS;
    const checkMs = reduceMotion ? REDUCED_CHECK_MS : CHECK_MS;

    phaseTimers.current.push(
      window.setTimeout(() => {
        setPhase('checked');
      }, strikeMs),
    );
    phaseTimers.current.push(
      window.setTimeout(() => {
        setPhase('rewarding');
        // Armar ANTES do complete para capturar emits/pousos da API.
        armRewardSettleWait();
        onComplete(origin);
      }, strikeMs + checkMs),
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

  // Rollback: API falhou e o log otimista sumiu.
  useEffect(() => {
    if (exiting !== 'complete') return;
    if (phase !== 'rewarding' && phase !== 'settling') return;
    if (busy) return;
    if (occurrence.status === 'done') return;
    clearPhaseTimers();
    setExiting(null);
    setPhase('idle');
    setRollback(true);
    abortSettleWait();
    releaseHeldLock();
    void animate(x, 0, { type: 'spring', stiffness: 420, damping: 30 });
    const timer = window.setTimeout(() => setRollback(false), 520);
    return () => window.clearTimeout(timer);
  }, [busy, exiting, occurrence.status, phase, x]);

  // Sucesso: settle espera pouso real de XP + meta (com timeout de segurança).
  useEffect(() => {
    if (!done || busy || exiting !== 'complete') return;
    if (phase !== 'rewarding' && phase !== 'checked') return;
    if (settleStarted.current) return;
    settleStarted.current = true;
    setPhase('settling');
    const flights = settlePromise.current ?? waitActivityRewardFlights({ reduceMotion });
    void flights.then(() => {
      settlePromise.current = null;
      settleAbort.current = null;
      settleStarted.current = false;
      x.set(0);
      setExiting(null);
      setPhase('idle');
      releaseHeldLock();
    });
  }, [busy, done, exiting, phase, reduceMotion, x]);

  const showStrike = phase === 'striking' || phase === 'checked' || phase === 'rewarding' || phase === 'settling' || done;
  const showBurst = phase === 'checked' || phase === 'rewarding' || phase === 'settling';
  const showCheckDone = showBurst || (exiting === 'complete' && phase !== 'striking' && phase !== 'idle');

  return (
    <motion.article
      ref={containerRef}
      layout="position"
      layoutId={`activity-occurrence-${occurrence.activity_id}-${occurrence.occurrence_key}`}
      transition={{
        layout: {
          type: 'spring',
          stiffness: 330,
          damping: 27,
          mass: 0.82,
          delay: phase === 'settling' && !reduceMotion ? 0.12 : 0,
        },
      }}
      className={`activity-quick-card${done ? ' activity-quick-card--done' : ''}${exiting ? ` activity-quick-card--exit-${exiting}` : ''}${showBurst ? ' activity-quick-card--burst' : ''}${phase === 'striking' ? ' activity-quick-card--striking' : ''}${rollback ? ' activity-quick-card--rollback' : ''}`}
      data-no-nav-swipe
      data-complete-phase={phase}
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
          const completeOk =
            info.offset.x > width * COMPLETE_RATIO || (info.velocity.x > VELOCITY && info.offset.x > width * 0.18);
          const archiveOk =
            info.offset.x < -width * ARCHIVE_RATIO || (info.velocity.x < -VELOCITY && info.offset.x < -width * 0.18);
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
        {showStrike ? <span className="activity-quick-card__strike" aria-hidden /> : null}
        {!done ? (
          <button
            ref={checkRef}
            type="button"
            className={`activity-quick-card__check${showCheckDone ? ' activity-quick-card__check--done' : ''}`}
            aria-label={`Concluir ${occurrence.name}`}
            disabled={busy || Boolean(exiting) || completionLocked}
            onClick={() => commitComplete(checkRef.current)}
          >
            {showCheckDone ? <Check size={18} strokeWidth={3} /> : <Icon size={18} />}
          </button>
        ) : null}
        <button
          type="button"
          className="activity-quick-card__body"
          onClick={openDetails}
          aria-label={`Detalhes de ${occurrence.name}`}
        >
          <span className="activity-quick-card__title-row">
            <strong>{occurrence.name}</strong>
            {xpLabel ? (
              <span className="activity-quick-card__xp" aria-label={`Recompensa ${xpLabel}`}>{xpLabel}</span>
            ) : null}
          </span>
          <small>{occurrence.not_planned_today ? 'Fora de hoje' : (occurrence.time ?? 'Quando eu quiser')}</small>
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
            onClick={openDetails}
            aria-label="Detalhes da atividade"
          >
            <Info size={18} strokeWidth={2.4} aria-hidden />
          </button>
        )}
      </motion.div>
    </motion.article>
  );
}
