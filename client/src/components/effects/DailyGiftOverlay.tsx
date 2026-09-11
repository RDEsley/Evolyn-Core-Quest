import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Snowflake, Sparkles, Zap } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { LottieView } from '@/components/ui/LottieView';
import { MiniErrorBoundary } from '@/components/ui/MiniErrorBoundary';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { claimDailyGift } from '@/lib/api/daily-gift';
import { getErrorMessage } from '@/lib/api-errors';
import { DAILY_GIFT_OPEN_EVENT } from '@/lib/daily-gift-ui';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { emitWalletChanged } from '@/lib/wallet-events';
import { emitXpEarned } from '@/lib/xp-orbs';
import { showGameToast } from '@/lib/game-toast';
import { playSuccess, playUnlock } from '@/lib/sounds';
import { successHaptic } from '@/lib/platform/native-runtime';
import { useAuth } from '@/hooks/useAuth';
import { useApp } from '@/hooks/useApp';
import { COSMETIC_BY_ID } from '@/lib/cosmetics-meta';
import { emitProgressionFeedback } from '@/lib/progression-feedback';
import { resolveCosmeticos } from '@/types';
import type { DailyGiftRewardPayload } from '@shared/economy/daily-gift';
import type { LevelUpCelebration } from '@/types';

type Phase = 'closed' | 'opening' | 'reveal';

const OPENING_LOTTIE_URL = '/assets/OpeningGift.json';
const REWARD_LIGHT_LOTTIE_URL = '/assets/RewardLight.json';
const REDUCED_OPEN_MS = 450;
/** Safety if OpeningGift never fires onComplete / fails to load. */
const OPENING_SAFETY_MS = 3200;
const OPENING_ASSET_FAIL_MS = 1800;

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
 * Celebração do Presente Diário: OpeningGift → reveal com RewardLight em loop.
 */
export function DailyGiftOverlay() {
  const reduceMotion = Boolean(useReducedMotion());
  const { applyUser } = useAuth();
  const { refresh } = useApp();
  const openingData = useLottieAsset(OPENING_LOTTIE_URL, !reduceMotion);
  const rewardLightData = useLottieAsset(REWARD_LIGHT_LOTTIE_URL);
  const [phase, setPhase] = useState<Phase>('closed');
  const [reward, setReward] = useState<DailyGiftRewardPayload | null>(null);
  const [claiming, setClaiming] = useState(false);
  const busyRef = useRef(false);
  const timers = useRef<number[]>([]);
  const fxDone = useRef(false);
  const revealedRef = useRef(false);
  const rewardCardRef = useRef<HTMLDivElement>(null);
  const pendingLevelUp = useRef<LevelUpCelebration | null>(null);
  const pendingRewardRef = useRef<DailyGiftRewardPayload | null>(null);
  const pendingBalanceRef = useRef<{ leaves: number; golden: number } | null>(null);

  const clearTimers = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
  }, []);

  const close = useCallback(() => {
    const levelUp = pendingLevelUp.current;
    pendingLevelUp.current = null;
    pendingRewardRef.current = null;
    pendingBalanceRef.current = null;
    clearTimers();
    busyRef.current = false;
    setPhase('closed');
    setReward(null);
    setClaiming(false);
    fxDone.current = false;
    revealedRef.current = false;
    if (levelUp) {
      timers.current.push(
        window.setTimeout(() => {
          emitProgressionFeedback({ level_up: levelUp });
        }, 120),
      );
    }
  }, [clearTimers]);

  const applyRewardFx = useCallback(
    (payload: DailyGiftRewardPayload, balance?: { leaves: number; golden: number }) => {
      if (fxDone.current) return;
      fxDone.current = true;
      playUnlock();
      void successHaptic();
      if (payload.xp && payload.xp > 0) {
        emitXpEarned(payload.xp);
      }
      const origin = rewardCardRef.current;
      if (payload.leaves && payload.leaves > 0) {
        emitLeafFlight(payload.leaves, 'leaf', origin);
        if (balance) {
          window.setTimeout(() => {
            emitWalletChanged({
              currency: 'leaves',
              delta: payload.leaves!,
              balanceAfter: balance.leaves,
              source: 'daily_gift',
            });
          }, reduceMotion ? 0 : 820);
        }
      }
      if (payload.golden && payload.golden > 0) {
        emitLeafFlight(payload.golden, 'golden', origin);
        if (balance) {
          window.setTimeout(() => {
            emitWalletChanged({
              currency: 'golden_leaves',
              delta: payload.golden!,
              balanceAfter: balance.golden,
              source: 'daily_gift',
            });
          }, reduceMotion ? 0 : 820);
        }
      }
    },
    [reduceMotion],
  );

  const enterReveal = useCallback(
    (payload: DailyGiftRewardPayload, balance?: { leaves: number; golden: number }) => {
      if (revealedRef.current) return;
      revealedRef.current = true;
      clearTimers();
      setReward(payload);
      setPhase('reveal');
      window.requestAnimationFrame(() => {
        applyRewardFx(payload, balance);
      });
    },
    [applyRewardFx, clearTimers],
  );

  const scheduleOpeningFallback = useCallback(
    (payload: DailyGiftRewardPayload, balance: { leaves: number; golden: number }) => {
      pendingRewardRef.current = payload;
      pendingBalanceRef.current = balance;
      if (reduceMotion) {
        timers.current.push(
          window.setTimeout(() => enterReveal(payload, balance), REDUCED_OPEN_MS),
        );
        return;
      }
      timers.current.push(
        window.setTimeout(() => {
          if (!revealedRef.current && pendingRewardRef.current) {
            enterReveal(pendingRewardRef.current, pendingBalanceRef.current ?? undefined);
          }
        }, OPENING_SAFETY_MS),
      );
      timers.current.push(
        window.setTimeout(() => {
          if (!revealedRef.current && !openingData && pendingRewardRef.current) {
            enterReveal(pendingRewardRef.current, pendingBalanceRef.current ?? undefined);
          }
        }, OPENING_ASSET_FAIL_MS),
      );
    },
    [enterReveal, openingData, reduceMotion],
  );

  const startClaim = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setClaiming(true);
    setPhase('opening');
    revealedRef.current = false;
    fxDone.current = false;
    try {
      const result = await claimDailyGift();
      pendingLevelUp.current = result.level_up;
      applyUser(result.user);
      window.dispatchEvent(new Event('evolyn:daily-gift-claimed'));
      void refresh();
      playSuccess();
      setReward(result.reward);
      const cosmeticos = resolveCosmeticos(result.user.cosmeticos, result.user.gamificacao.nivel_xp);
      const balance = {
        leaves: cosmeticos.moedas,
        golden: Number(result.user.gems ?? 0),
      };
      scheduleOpeningFallback(result.reward, balance);
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível abrir o presente.'), {
        variant: 'error',
      });
      close();
    } finally {
      setClaiming(false);
    }
  }, [applyUser, close, refresh, scheduleOpeningFallback]);

  const handleOpeningComplete = useCallback(() => {
    const payload = pendingRewardRef.current ?? reward;
    if (payload) enterReveal(payload, pendingBalanceRef.current ?? undefined);
  }, [enterReveal, reward]);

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

  // If OpeningGift loads late but still missing after claim, fall through via timers above.
  useEffect(() => {
    if (phase !== 'opening' || reduceMotion || !reward || openingData) return;
    // Asset still loading — OPENING_ASSET_FAIL_MS covers this.
  }, [openingData, phase, reduceMotion, reward]);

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
        {phase === 'opening' && !reduceMotion && reward && (
          <div className="daily-gift-overlay__lottie daily-gift-overlay__lottie--opening" aria-hidden>
            <MiniErrorBoundary
              fallback={null}
              onError={() => {
                if (pendingRewardRef.current) {
                  enterReveal(pendingRewardRef.current, pendingBalanceRef.current ?? undefined);
                }
              }}
            >
              {openingData ? (
                <LottieView
                  data={openingData}
                  loop={false}
                  contain
                  onComplete={handleOpeningComplete}
                />
              ) : null}
            </MiniErrorBoundary>
          </div>
        )}

        {phase === 'reveal' && reward && (
          <div className="daily-gift-reveal-wrap">
            <div className="daily-gift-overlay__lottie daily-gift-overlay__lottie--reward" aria-hidden>
              <MiniErrorBoundary fallback={null}>
                {rewardLightData ? <LottieView data={rewardLightData} loop contain /> : null}
              </MiniErrorBoundary>
            </div>
            <div className="daily-gift-reveal">
              <p className="daily-gift-reveal__eyebrow">Presente do dia</p>
              <h2 id="daily-gift-title" className="daily-gift-reveal__title">
                Você ganhou!
              </h2>
              <div
                ref={rewardCardRef}
                className={`daily-gift-reveal__reward daily-gift-reveal__reward--${reward.type}`}
              >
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
          </div>
        )}

        {phase === 'opening' && (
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
