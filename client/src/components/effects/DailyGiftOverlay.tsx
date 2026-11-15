import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Gift, Snowflake, Zap } from 'lucide-react';
import { FloatingRewardAmount } from '@/components/effects/FloatingRewardAmount';
import { GameButton } from '@/components/ui/GameButton';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { LottieView } from '@/components/ui/LottieView';
import { MiniErrorBoundary } from '@/components/ui/MiniErrorBoundary';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { claimDailyGift } from '@/lib/api/daily-gift';
import { claimNutritionMealReward } from '@/lib/api/nutrition';
import { claimDailyGoal, type DailyGoalId } from '@/lib/api/rewards';
import { getErrorMessage } from '@/lib/api-errors';
import {
  consumePendingGiftOpen,
  DAILY_GIFT_OPEN_EVENT,
  DAILY_GOAL_CLAIMED_EVENT,
  NUTRITION_GIFT_CLAIMED_EVENT,
  type EvolynGiftSource,
  type GiftOpenDetail,
} from '@/lib/daily-gift-ui';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { emitWalletChanged } from '@/lib/wallet-events';
import { emitXpEarned } from '@/lib/xp-orbs';
import { showGameToast } from '@/lib/game-toast';
import {
  playGiftOpeningSound,
  playSuccess,
  playEquip,
  playUnlock,
  preloadEventSounds,
  stopGiftOpeningSound,
} from '@/lib/sounds';
import { successHaptic } from '@/lib/platform/native-runtime';
import { useAuth } from '@/hooks/useAuth';
import { useApp } from '@/hooks/useApp';
import { COSMETIC_BY_ID } from '@/lib/cosmetics-meta';
import { emitProgressionFeedback } from '@/lib/progression-feedback';
import { resolveCosmeticos } from '@/types';
import type { DailyGiftRewardPayload } from '@shared/economy/daily-gift';
import { LOOT_RARITY_LABEL } from '@shared/economy/loot-box';
import { PET_BY_ID, resolvePetId } from '@shared/pets';
import { Broto } from '@/components/ui/Broto';
import { equipPet } from '@/lib/api/store';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { equipShopItem } from '@/lib/api';
import type { LevelUpCelebration } from '@/types';

type Phase = 'closed' | 'opening' | 'reveal';

const OPENING_LOTTIE_URL = '/assets/OpeningGift.json';
const REWARD_LIGHT_LOTTIE_URL = '/assets/RewardLight.json';
const REDUCED_OPEN_MS = 450;
/** Safety if OpeningGift never fires onComplete / fails to load. */
const OPENING_SAFETY_MS = 3200;
const OPENING_ASSET_FAIL_MS = 1800;

function rewardPrimaryKind(reward: DailyGiftRewardPayload): DailyGiftRewardPayload['type'] | 'cosmetic' {
  if ((reward.xp ?? 0) > 0 || reward.type === 'xp') return 'xp';
  if ((reward.leaves ?? 0) > 0 || reward.type === 'leaves') return 'leaves';
  if ((reward.golden ?? 0) > 0 || reward.type === 'golden') return 'golden';
  if ((reward.frozen ?? 0) > 0 || reward.type === 'frozen') return 'frozen';
  if (reward.cosmetic_id) return 'cosmetic';
  return reward.type;
}

function rewardStaticLabel(reward: DailyGiftRewardPayload): string {
  const kind = rewardPrimaryKind(reward);
  if (kind === 'xp' && (reward.xp ?? 0) > 0) return `+${reward.xp} XP`;
  if (kind === 'leaves' && reward.leaves) return `+${reward.leaves} Folhas`;
  if (kind === 'golden' && reward.golden) return `+${reward.golden} Folhas douradas`;
  if (kind === 'frozen' && reward.frozen) return `+${reward.frozen} ${reward.frozen === 1 ? 'Folga' : 'Folgas'}`;
  if (reward.cosmetic_id) {
    const meta = COSMETIC_BY_ID[reward.cosmetic_id];
    return meta?.nome ?? 'Item exclusivo';
  }
  if (reward.fallback && reward.golden) return `+${reward.golden} Folhas douradas`;
  if (reward.fallback && reward.leaves) return `+${reward.leaves} Folhas`;
  return 'Recompensa do dia';
}

function rewardNumericAmount(reward: DailyGiftRewardPayload): {
  amount: number;
  rewardType: 'xp' | 'leaves' | 'golden';
} | null {
  const kind = rewardPrimaryKind(reward);
  if (kind === 'xp' && (reward.xp ?? 0) > 0) return { amount: reward.xp ?? 0, rewardType: 'xp' };
  if (kind === 'leaves' && (reward.leaves ?? 0) > 0) {
    return { amount: reward.leaves ?? 0, rewardType: 'leaves' };
  }
  if (kind === 'golden' && (reward.golden ?? 0) > 0) {
    return { amount: reward.golden ?? 0, rewardType: 'golden' };
  }
  return null;
}

function RewardIcon({ reward }: { reward: DailyGiftRewardPayload }) {
  const kind = rewardPrimaryKind(reward);
  if (kind === 'xp') return <Zap size={28} aria-hidden />;
  if (kind === 'leaves') return <GameLeafIcon size={30} aria-hidden />;
  if (kind === 'golden') return <GoldenLeafIcon size={30} aria-hidden />;
  if (kind === 'frozen') return <Snowflake size={28} aria-hidden />;
  return <Gift size={28} aria-hidden />;
}

function RewardAmount({
  reward,
}: {
  reward: DailyGiftRewardPayload;
}) {
  const label = rewardStaticLabel(reward);
  const kind = rewardPrimaryKind(reward);
  return (
    <strong
      className={
        kind === 'xp'
          ? 'daily-gift-reveal__amount daily-gift-reveal__reward--xp'
          : undefined
      }
      aria-label={label}
    >
      {label}
    </strong>
  );
}

/** Pet secreto saído da caixa (0,001%): mostra o pet comemorando e deixa usar na hora. */
function PetReveal({
  reward,
  cardRef,
  preview = false,
}: {
  reward: DailyGiftRewardPayload;
  cardRef: React.RefObject<HTMLDivElement | null>;
  preview?: boolean;
}) {
  const { applyUser } = useAuth();
  const [equipped, setEquipped] = useState(false);
  const petId = resolvePetId(reward.cosmetic_id?.replace(/^pet_/, ''));
  const equip = async () => {
    try {
      const result = await equipPet(petId);
      applyUser(result.user);
      playEquip();
      setEquipped(true);
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível usar o pet agora.'), { variant: 'error' });
    }
  };
  return (
    <div ref={cardRef} className="daily-gift-border" data-rarity="secreto">
      <span className="daily-gift-border__glow" aria-hidden />
      <Broto pet={petId} mood="party" size={112} className="broto--hop" idle={false} />
      <span className="daily-gift-border__rarity">Pet secreto</span>
      <strong className="daily-gift-border__name">{PET_BY_ID[petId].nome}</strong>
      {preview ? null : (
        <button type="button" className="daily-gift-border__equip" disabled={equipped} onClick={() => void equip()}>
          {equipped ? 'Te acompanhando!' : 'Usar agora'}
        </button>
      )}
    </div>
  );
}

/** Borda nova saída da caixa: prévia no seu avatar, raridade e atalho para usar. */
function BorderReveal({
  reward,
  cardRef,
  preview = false,
}: {
  reward: DailyGiftRewardPayload;
  cardRef: React.RefObject<HTMLDivElement | null>;
  preview?: boolean;
}) {
  const { user, applyUser } = useAuth();
  const [equipped, setEquipped] = useState(false);
  const id = reward.cosmetic_id!;
  const rarity = reward.rarity ?? 'comum';
  const equip = async () => {
    try {
      const result = await equipShopItem('moldura_loja', id);
      if (result?.user) applyUser(result.user);
      playEquip();
      setEquipped(true);
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível usar a borda agora.'), { variant: 'error' });
    }
  };
  return (
    <div ref={cardRef} className="daily-gift-border" data-rarity={rarity}>
      <span className="daily-gift-border__glow" aria-hidden />
      <UserAvatar nome={user?.nome ?? 'Você'} avatarUrl={user?.avatar_url} borderLoja={id} size="lg" />
      <span className="daily-gift-border__rarity">{LOOT_RARITY_LABEL[rarity]}</span>
      <strong className="daily-gift-border__name">Borda {COSMETIC_BY_ID[id]?.nome ?? ''}</strong>
      {preview ? null : (
        <button type="button" className="daily-gift-border__equip" disabled={equipped} onClick={() => void equip()}>
          {equipped ? 'Equipada!' : 'Usar no perfil'}
        </button>
      )}
    </div>
  );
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
  const giftSourceRef = useRef<EvolynGiftSource>('daily_goal');
  const [giftSource, setGiftSource] = useState<EvolynGiftSource>('daily_goal');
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
    stopGiftOpeningSound(100);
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
              source:
                giftSourceRef.current === 'nutrition_day' ? 'nutrition_meal_reward' : 'daily_gift',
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
              source:
                giftSourceRef.current === 'nutrition_day' ? 'nutrition_meal_reward' : 'daily_gift',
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
      stopGiftOpeningSound(140);
      setReward(payload);
      setPhase('reveal');
      window.requestAnimationFrame(() => {
        applyRewardFx(payload, balance);
      });
    },
    [applyRewardFx, clearTimers],
  );

  const scheduleOpeningFallback = useCallback(
    (payload: DailyGiftRewardPayload, balance?: { leaves: number; golden: number }) => {
      pendingRewardRef.current = payload;
      pendingBalanceRef.current = balance ?? null;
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

  const startClaim = useCallback(async (preview?: DailyGiftRewardPayload) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setClaiming(true);
    setPhase('opening');
    revealedRef.current = false;
    fxDone.current = false;
    playGiftOpeningSound(playSuccess);
    if (preview) {
      // Painel de testes: só a animação, sem servidor e sem crédito.
      setReward(preview);
      scheduleOpeningFallback(preview);
      setClaiming(false);
      return;
    }
    try {
      const source = giftSourceRef.current;
      const result = source.startsWith('goal:')
        ? await claimDailyGoal(source.slice(5) as DailyGoalId)
        : source === 'nutrition_day'
          ? await claimNutritionMealReward()
          : await claimDailyGift();
      pendingLevelUp.current = result.level_up ?? null;
      applyUser(result.user);
      window.dispatchEvent(
        new Event(
          source.startsWith('goal:')
            ? DAILY_GOAL_CLAIMED_EVENT
            : source === 'nutrition_day' ? NUTRITION_GIFT_CLAIMED_EVENT : 'evolyn:daily-gift-claimed',
        ),
      );
      void refresh();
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
    const consumedIds = new Set<string>();
    const openFromDetail = (detail: GiftOpenDetail | null | undefined) => {
      if (!detail?.requestId || consumedIds.has(detail.requestId)) return;
      consumedIds.add(detail.requestId);
      const source: EvolynGiftSource =
        detail.source === 'nutrition_day' || detail.source === 'preview' || detail.source.startsWith('goal:')
          ? detail.source
          : 'daily_goal';
      if (source === 'preview' && !detail.preview) return;
      giftSourceRef.current = source;
      setGiftSource(source);
      void startClaim(source === 'preview' ? detail.preview : undefined);
    };

    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<GiftOpenDetail>).detail;
      // Event e pending compartilham o mesmo requestId — consumir evita double open.
      consumePendingGiftOpen();
      openFromDetail(detail);
    };

    window.addEventListener(DAILY_GIFT_OPEN_EVENT, onOpen);
    preloadEventSounds(['giftOpening', 'levelUp']);
    // Cold mount: se o clique aconteceu antes do lazy chunk, a pending ainda está viva.
    openFromDetail(consumePendingGiftOpen());

    return () => {
      window.removeEventListener(DAILY_GIFT_OPEN_EVENT, onOpen);
      stopGiftOpeningSound(80);
    };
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
              <p className="daily-gift-reveal__eyebrow">
                {giftSource === 'nutrition_day' ? 'Presente das refeições' : 'Presente do dia'}
              </p>
              <h2 id="daily-gift-title" className="daily-gift-reveal__title">
                Você ganhou!
              </h2>
              {reward.type === 'pet' && reward.cosmetic_id ? (
                <PetReveal reward={reward} cardRef={rewardCardRef} preview={giftSource === 'preview'} />
              ) : reward.type === 'border' && reward.cosmetic_id ? (
                <BorderReveal reward={reward} cardRef={rewardCardRef} preview={giftSource === 'preview'} />
              ) : (
              <div
                ref={rewardCardRef}
                className={`daily-gift-reveal__reward daily-gift-reveal__reward--${reward.type}`}
                data-rarity={reward.rarity}
              >
                <span className="daily-gift-reveal__icon">
                  <RewardIcon reward={reward} />
                </span>
                <RewardAmount reward={reward} />
                {reward.fallback && reward.rarity ? (
                  <span className="daily-gift-reveal__dup">
                    Borda {LOOT_RARITY_LABEL[reward.rarity]} repetida: virou Folhas
                  </span>
                ) : null}
                {(() => {
                  const numeric = rewardNumericAmount(reward);
                  if (!numeric) return null;
                  return (
                    <FloatingRewardAmount
                      amount={numeric.amount}
                      rewardType={numeric.rewardType}
                      reduceMotion={reduceMotion}
                    />
                  );
                })()}
              </div>
              )}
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
