import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import {
  consumeHomeCelebration,
  HOME_CELEBRATION_QUEUED_EVENT,
  peekNextHomeCelebration,
  type HomeCelebration,
} from '@/lib/home-celebrations';
import { setCelebrationNavLocked, isCelebrationNavLocked } from '@/lib/celebration-nav-lock';
import {
  playFrozenStreakCeremonySound,
  playStreak,
  playStreakUpCeremonySound,
  preloadEventSounds,
  stopFrozenStreakCeremonySound,
  stopStreakUpCeremonySound,
} from '@/lib/sounds';
import { successHaptic } from '@/lib/platform/native-runtime';
import {
  acquireFullscreenCelebration,
  releaseFullscreenCelebration,
} from '@/lib/fullscreen-celebration';
import { prewarmLottieAsset } from '@/hooks/useLottieAsset';
import { Snowflake } from 'lucide-react';
import { Capacitor } from '@capacitor/core';

const FIRE_STREAK_URL = '/assets/fire-streak.json';

/**
 * Timeline streak_up (~2.5s): número anterior, saída atenuada, novo número e fogo.
 * Não é dismissível pelo toque.
 */
const STREAK_HOLD_FROM_MS = 360;
const STREAK_FADE_MS = 160;
const STREAK_EXIT_MS = 160;
const STREAK_IMPACT_MS = STREAK_HOLD_FROM_MS + STREAK_FADE_MS + STREAK_EXIT_MS;
const STREAK_SETTLE_MS = 210;
const STREAK_HOLD_AFTER_MS = 1550;
const STREAK_TOTAL_MS = STREAK_IMPACT_MS + STREAK_SETTLE_MS + STREAK_HOLD_AFTER_MS + 140;
const STREAK_REDUCED_CHANGE_MS = 620;
const STREAK_REDUCED_MS = 1550;
const HOLD_FROZEN_MS = 3400;

async function startCelebration(
  next: HomeCelebration,
  setEvent: (value: HomeCelebration | null) => void,
  showingRef: { current: boolean },
) {
  showingRef.current = true;
  consumeHomeCelebration(next.id);
  const slot = next.kind === 'frozen' ? 'frozen' : 'streak';
  preloadEventSounds([next.kind === 'streak_up' ? 'streakUp' : 'frozenStreak']);
  await acquireFullscreenCelebration(slot);
  if (next.kind === 'streak_up') void prewarmLottieAsset(FIRE_STREAK_URL);
  setEvent(next);
}

/**
 * Celebração de Dia Ativo na Home.
 * streak_up: número + fire-streak (não dismissível).
 * frozen: overlay próprio (toque para fechar).
 *
 * Bloqueio de nav via celebration-nav-lock (compatível com BrowserRouter).
 * O hook de Data Router foi removido — causava white screen na 0.3.0.
 */
export function HomeCelebrationHost() {
  const reduceMotion = Boolean(useReducedMotion());
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  const [event, setEvent] = useState<HomeCelebration | null>(null);
  const showingRef = useRef(false);
  const streakBlocking = isHome && event?.kind === 'streak_up';

  useEffect(() => {
    setCelebrationNavLocked(streakBlocking);
    return () => setCelebrationNavLocked(false);
  }, [streakBlocking]);

  // Browser/PWA: temporary history trap during streak_up (BrowserRouter-safe).
  useEffect(() => {
    if (!streakBlocking) return undefined;
    const LOCK_KEY = 'evolynStreakLock';
    const lockState = { ...(typeof window.history.state === 'object' && window.history.state
      ? window.history.state
      : {}), [LOCK_KEY]: 1 };
    window.history.pushState(lockState, '');

    const onPopState = () => {
      if (!isCelebrationNavLocked()) return;
      window.history.pushState(lockState, '');
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (
        typeof window.history.state === 'object' &&
        window.history.state &&
        (window.history.state as { evolynStreakLock?: number }).evolynStreakLock
      ) {
        window.history.back();
      }
    };
  }, [streakBlocking]);

  useEffect(() => {
    if (!streakBlocking || !Capacitor.isNativePlatform()) return undefined;
    let cancelled = false;
    let remove: (() => void) | undefined;
    void (async () => {
      const { App } = await import('@capacitor/app');
      if (cancelled) return;
      const handle = await App.addListener('backButton', () => {
        // Consome o back — não sai da tela durante streak_up.
      });
      if (cancelled) {
        void handle.remove();
        return;
      }
      remove = () => {
        void handle.remove();
      };
    })();
    return () => {
      cancelled = true;
      remove?.();
    };
  }, [streakBlocking]);

  useEffect(() => {
    if (!isHome) return undefined;
    const tryStart = () => {
      if (!isHome || showingRef.current) return;
      const next = peekNextHomeCelebration();
      if (!next) return;
      void startCelebration(next, setEvent, showingRef);
    };
    tryStart();
    window.addEventListener(HOME_CELEBRATION_QUEUED_EVENT, tryStart);

    return () => window.removeEventListener(HOME_CELEBRATION_QUEUED_EVENT, tryStart);
  }, [isHome]);

  useEffect(() => {
    return () => {
      setCelebrationNavLocked(false);
      stopStreakUpCeremonySound(80);
      stopFrozenStreakCeremonySound(80);
      if (showingRef.current) {
        releaseFullscreenCelebration('streak');
        releaseFullscreenCelebration('frozen');
        showingRef.current = false;
      }
    };
  }, []);

  useEffect(() => {
    if (!event || !isHome) return undefined;
    const timers: number[] = [];
    const finish = (holdMs: number) => {
      timers.push(
        window.setTimeout(() => {
          const slot = event.kind === 'frozen' ? 'frozen' : 'streak';
          if (event.kind === 'streak_up') stopStreakUpCeremonySound(140);
          else stopFrozenStreakCeremonySound(140);
          releaseFullscreenCelebration(slot);
          showingRef.current = false;
          setEvent(null);
          const leftover = peekNextHomeCelebration();
          if (leftover && isHome) void startCelebration(leftover, setEvent, showingRef);
        }, holdMs),
      );
    };

    if (event.kind === 'streak_up') {
      finish(reduceMotion ? STREAK_REDUCED_MS : STREAK_TOTAL_MS);
    } else {
      finish(HOLD_FROZEN_MS);
    }

    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [event, isHome, reduceMotion]);

  const dismissFrozen = () => {
    if (!event || event.kind !== 'frozen') return;
    stopFrozenStreakCeremonySound(120);
    releaseFullscreenCelebration('frozen');
    showingRef.current = false;
    setEvent(null);
  };

  return (
    <AnimatePresence mode="wait">
      {isHome && event?.kind === 'streak_up' && (
        <StreakUpOverlay key={event.id} event={event} reduceMotion={reduceMotion} />
      )}
      {isHome && event?.kind === 'frozen' && (
        <FrozenOverlay
          key={event.id}
          event={event}
          reduceMotion={reduceMotion}
          onDismiss={dismissFrozen}
        />
      )}
    </AnimatePresence>
  );
}

interface StreakUpOverlayProps {
  event: Extract<HomeCelebration, { kind: 'streak_up' }>;
  reduceMotion: boolean;
}

function StreakUpOverlay({ event, reduceMotion }: StreakUpOverlayProps) {
  const fireData = useLottieAsset(FIRE_STREAK_URL, !reduceMotion);
  const [phase, setPhase] = useState<'from' | 'fade' | 'exit' | 'impact' | 'to'>('from');
  const hapticDone = useRef(false);

  useEffect(() => {
    if (reduceMotion) {
      setPhase('from');
      const reveal = window.setTimeout(() => {
        setPhase('to');
        playStreakUpCeremonySound(playStreak);
        if (!hapticDone.current) {
          hapticDone.current = true;
          void successHaptic();
        }
      }, STREAK_REDUCED_CHANGE_MS);
      return () => {
        window.clearTimeout(reveal);
        stopStreakUpCeremonySound(160);
      };
    }

    setPhase('from');
    const fade = window.setTimeout(() => setPhase('fade'), STREAK_HOLD_FROM_MS);
    const exit = window.setTimeout(
      () => setPhase('exit'),
      STREAK_HOLD_FROM_MS + STREAK_FADE_MS,
    );
    const impact = window.setTimeout(() => {
      setPhase('impact');
      playStreakUpCeremonySound(playStreak);
      if (!hapticDone.current) {
        hapticDone.current = true;
        void successHaptic();
      }
    }, STREAK_IMPACT_MS);
    const settle = window.setTimeout(
      () => setPhase('to'),
      STREAK_IMPACT_MS + STREAK_SETTLE_MS,
    );

    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(exit);
      window.clearTimeout(impact);
      window.clearTimeout(settle);
      stopStreakUpCeremonySound(160);
    };
  }, [event.id, reduceMotion]);

  const showFire = !reduceMotion && (phase === 'impact' || phase === 'to') && fireData;
  const display =
    phase === 'to' || phase === 'impact' ? event.streak_atual : event.streak_anterior;

  return (
    <motion.div
      className="streak-cinema"
      role="status"
      aria-live="assertive"
      aria-label={`Sequência: ${event.streak_atual} ${event.streak_atual === 1 ? 'semana' : 'semanas'}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0.12 : 0.28 }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="streak-cinema__veil" aria-hidden />
      {showFire ? (
        <div
          className={`streak-cinema__fire${phase === 'to' ? ' streak-cinema__fire--rise' : ''}`}
          aria-hidden
        >
          <LottieView data={fireData} loop={false} contain />
        </div>
      ) : null}
      <motion.p
        key={`${phase}-${display}`}
        className={`streak-cinema__number${phase === 'fade' || phase === 'exit' ? ' streak-cinema__number--fade' : ''}${reduceMotion && phase === 'from' ? ' streak-cinema__number--quiet-from' : ''}${phase === 'impact' || phase === 'to' ? ' streak-cinema__number--burst' : ''}`}
        initial={
          reduceMotion ? false : phase === 'fade'
            ? { opacity: 1, scale: 1, filter: 'grayscale(0)' }
            : phase === 'exit'
              ? { opacity: 0.72, y: 0, scale: 1 }
              : phase === 'impact'
                ? { opacity: 0, y: -64, scale: 0.72, rotateX: -24 }
                : phase === 'to'
                  ? { opacity: 1, y: 0, scale: 1.12 }
                  : { scale: 0.94, opacity: 0.95 }
        }
        animate={
          reduceMotion ? { opacity: 1, scale: 1, y: 0 } : phase === 'fade'
            ? { opacity: 0.72, scale: 0.98, filter: 'grayscale(1)' }
            : phase === 'exit'
              ? { opacity: 0, y: 26, scale: 0.82 }
              : phase === 'impact'
                ? { opacity: 1, y: 0, scale: 1.12, rotateX: 0 }
                : { opacity: 1, y: 0, scale: 1, rotateX: 0 }
        }
        transition={
          reduceMotion ? { duration: 0 } : phase === 'fade' || phase === 'exit'
            ? { duration: 0.28, ease: 'easeOut' }
            : phase === 'impact'
              ? { type: 'spring', stiffness: 340, damping: 18 }
              : { type: 'spring', stiffness: 220, damping: 20 }
        }
        data-phase={phase}
      >
        {display}
      </motion.p>
      <p className="streak-cinema__caption">
        {event.streak_atual === 1 ? 'Semana garantida!' : 'semanas seguidas'}
      </p>
    </motion.div>
  );
}

interface FrozenOverlayProps {
  event: Extract<HomeCelebration, { kind: 'frozen' }>;
  reduceMotion: boolean;
  onDismiss: () => void;
}

function FrozenOverlay({ event, reduceMotion, onDismiss }: FrozenOverlayProps) {
  useEffect(() => {
    void successHaptic();
    playFrozenStreakCeremonySound();
    return () => stopFrozenStreakCeremonySound(160);
  }, [event.id]);

  return (
    <motion.button
      type="button"
      className="streak-home-overlay streak-home-overlay--frozen"
      aria-live="polite"
      onClick={onDismiss}
      initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.18 }}
    >
      <motion.div
        className="streak-home-card streak-home-card--frozen"
        initial={reduceMotion ? false : { scale: 0.88, y: 16, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { scale: 0.94, y: 8, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 26, mass: 0.8 }}
      >
        <div className="streak-home-ice" aria-hidden>
          <span className="streak-home-ice__glow" />
          <span className="streak-home-ice__crystal">
            <Snowflake size={42} strokeWidth={2.1} />
          </span>
        </div>

        <p className="streak-home-card__kicker streak-home-card__kicker--ice">Folga</p>
        <p className="streak-home-card__count streak-home-card__count--ice">
          {event.preserved_streak}
        </p>
        <p className="streak-home-card__copy">
          {event.frozen_days.length > 1
            ? `${event.frozen_days.length} dias protegidos. Sua sequência de ${event.preserved_streak} dias foi mantida.`
            : `1 dia protegido. Sua sequência de ${event.preserved_streak} dias foi mantida.`}
        </p>
        <span className="streak-home-card__hint">Toque para continuar</span>
      </motion.div>
    </motion.button>
  );
}
