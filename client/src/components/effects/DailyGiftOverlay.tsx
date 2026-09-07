import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Gift, Snowflake, Sparkles, Zap } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { claimDailyGift } from '@/lib/api/daily-gift';
import { getErrorMessage } from '@/lib/api-errors';
import { DAILY_GIFT_OPEN_EVENT, emitLeafPulse } from '@/lib/daily-gift-ui';
import { emitXpEarned } from '@/lib/xp-orbs';
import { showGameToast } from '@/lib/game-toast';
import { playSuccess, playUnlock } from '@/lib/sounds';
import { successHaptic } from '@/lib/platform/native-runtime';
import { useAuth } from '@/hooks/useAuth';
import { useApp } from '@/hooks/useApp';
import { COSMETIC_BY_ID } from '@/lib/cosmetics-meta';
import { emitProgressionFeedback } from '@/lib/progression-feedback';
import type { DailyGiftRewardPayload } from '@shared/economy/daily-gift';
import type { LevelUpCelebration } from '@/types';

type Phase = 'closed' | 'box' | 'glow' | 'burst' | 'reveal';

const BOX_MS = 1200;
const GLOW_MS = 1000;
const BURST_MS = 900;
const REDUCED_TO_REVEAL_MS = 400;

function rewardLabel(reward: DailyGiftRewardPayload): string {
  if (reward.type === 'xp' && reward.xp) return `+${reward.xp} XP`;
  if (reward.type === 'leaves' && reward.leaves) return `+${reward.leaves} Folhas`;
  if (reward.type === 'golden' && reward.golden) return `+${reward.golden} Folhas douradas`;
  if (reward.type === 'frozen' && reward.frozen) return `+${reward.frozen} Frozen Streak`;
  if (reward.cosmetic_id) {
    const meta = COSMETIC_BY_ID[reward.cosmetic_id];
    return meta?.nome ?? 'Item exclusivo';
  }
  if (reward.fallback && reward.golden) return `+${reward.golden} Folhas douradas`;
  if (reward.fallback && reward.leaves) return `+${reward.leaves} Folhas`;
  return 'Recompensa do dia';
}

function RewardIcon({ reward }: { reward: DailyGiftRewardPayload }) {
  if (reward.type === 'xp') return <Zap size={28} aria-hidden />;
  if (reward.type === 'leaves') return <GameLeafIcon size={30} aria-hidden />;
  if (reward.type === 'golden') return <GoldenLeafIcon size={30} aria-hidden />;
  if (reward.type === 'frozen') return <Snowflake size={28} aria-hidden />;
  return <Sparkles size={28} aria-hidden />;
}

/**
 * Celebração do Presente Diário (~5s): box shake → glow → burst → reveal.
 * Toque para fechar após o reveal. Reduced motion encurta o ritual.
 */
export function DailyGiftOverlay() {
  const reduceMotion = Boolean(useReducedMotion());
  const { applyUser } = useAuth();
  const { refresh } = useApp();
  const [phase, setPhase] = useState<Phase>('closed');
  const [reward, setReward] = useState<DailyGiftRewardPayload | null>(null);
  const [claiming, setClaiming] = useState(false);
  const busyRef = useRef(false);
  const timers = useRef<number[]>([]);
  const fxDone = useRef(false);
  const pendingLevelUp = useRef<LevelUpCelebration | null>(null);

  const clearTimers = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
  }, []);

  const close = useCallback(() => {
    const levelUp = pendingLevelUp.current;
    pendingLevelUp.current = null;
    clearTimers();
    busyRef.current = false;
    setPhase('closed');
    setReward(null);
    setClaiming(false);
    fxDone.current = false;
    if (levelUp) {
      timers.current.push(
        window.setTimeout(() => {
          emitProgressionFeedback({ level_up: levelUp });
        }, 120),
      );
    }
  }, [clearTimers]);

  const applyRewardFx = useCallback((payload: DailyGiftRewardPayload) => {
    if (fxDone.current) return;
    fxDone.current = true;
    playUnlock();
    void successHaptic();
    if (payload.xp && payload.xp > 0) {
      emitXpEarned(payload.xp);
    }
    if (payload.leaves && payload.leaves > 0) {
      // TODO: partículas de Folhas voando até a pill; por ora pulso simples se data-leaf-target existir.
      emitLeafPulse(payload.leaves);
    }
    if (payload.golden && payload.golden > 0) {
      emitLeafPulse(payload.golden);
    }
  }, []);

  const runCeremony = useCallback(
    (payload: DailyGiftRewardPayload) => {
      clearTimers();
      setReward(payload);

      if (reduceMotion) {
        setPhase('reveal');
        applyRewardFx(payload);
        return;
      }

      setPhase('box');
      timers.current.push(
        window.setTimeout(() => setPhase('glow'), BOX_MS),
        window.setTimeout(() => setPhase('burst'), BOX_MS + GLOW_MS),
        window.setTimeout(() => {
          setPhase('reveal');
          applyRewardFx(payload);
        }, BOX_MS + GLOW_MS + BURST_MS),
      );
    },
    [applyRewardFx, clearTimers, reduceMotion],
  );

  const startClaim = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setClaiming(true);
    setPhase(reduceMotion ? 'reveal' : 'box');
    try {
      const result = await claimDailyGift();
      pendingLevelUp.current = result.level_up;
      applyUser(result.user);
      window.dispatchEvent(new Event('evolyn:daily-gift-claimed'));
      void refresh();
      playSuccess();
      if (reduceMotion) {
        timers.current.push(
          window.setTimeout(() => {
            setReward(result.reward);
            applyRewardFx(result.reward);
          }, REDUCED_TO_REVEAL_MS),
        );
      } else {
        runCeremony(result.reward);
      }
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível abrir o presente.'), {
        variant: 'error',
      });
      close();
    } finally {
      setClaiming(false);
    }
  }, [applyRewardFx, applyUser, close, reduceMotion, refresh, runCeremony]);

  useEffect(() => {
    const onOpen = () => {
      void startClaim();
    };
    window.addEventListener(DAILY_GIFT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(DAILY_GIFT_OPEN_EVENT, onOpen);
  }, [startClaim]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  useEffect(() => {
    if (phase === 'closed') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && phase === 'reveal') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, phase]);

  if (phase === 'closed') return null;

  const canDismiss = phase === 'reveal' && reward != null;

  return createPortal(
    <div
      className={`daily-gift-overlay daily-gift-overlay--${phase}${reduceMotion ? ' daily-gift-overlay--reduced' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-gift-title"
      onClick={() => {
        if (canDismiss) close();
      }}
    >
      <motion.div
        className="daily-gift-overlay__stage"
        initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(event) => event.stopPropagation()}
      >
        {(phase === 'box' || phase === 'glow' || phase === 'burst') && (
          <div className={`daily-gift-box daily-gift-box--${phase}`} aria-hidden>
            <Gift size={56} strokeWidth={1.75} />
            {phase === 'glow' || phase === 'burst' ? (
              <span className="daily-gift-box__glow" aria-hidden />
            ) : null}
            {phase === 'burst' ? <span className="daily-gift-box__burst" aria-hidden /> : null}
          </div>
        )}

        {phase === 'reveal' && reward && (
          <div className="daily-gift-reveal">
            <p className="daily-gift-reveal__eyebrow">Presente do dia</p>
            <h2 id="daily-gift-title" className="daily-gift-reveal__title">
              Você ganhou!
            </h2>
            <div className={`daily-gift-reveal__reward daily-gift-reveal__reward--${reward.type}`}>
              <span className="daily-gift-reveal__icon">
                <RewardIcon reward={reward} />
              </span>
              <strong>{rewardLabel(reward)}</strong>
            </div>
            <GameButton className="mt-4 w-full" onClick={close}>
              Continuar
            </GameButton>
            <p className="daily-gift-reveal__hint">Toque fora para fechar</p>
          </div>
        )}

        {phase !== 'reveal' && (
          <p className="daily-gift-overlay__status" aria-live="polite">
            {claiming ? 'Abrindo presente…' : 'Preparando sua recompensa…'}
          </p>
        )}
        {phase === 'reveal' && !reward && (
          <p className="daily-gift-overlay__status" aria-live="polite">
            Abrindo presente…
          </p>
        )}
      </motion.div>
    </div>,
    document.body,
  );
}
