import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, Coffee, Leaf, Moon, Soup, UtensilsCrossed } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { LottieView } from '@/components/ui/LottieView';
import { MiniErrorBoundary } from '@/components/ui/MiniErrorBoundary';
import { GameLeafIcon } from '@/components/ui/CurrencyIcon';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { claimNutritionMealReward, type NutritionMealRewardStatus } from '@/lib/api/nutrition';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { emitWalletChanged } from '@/lib/wallet-events';
import { useAuth } from '@/hooks/useAuth';
import { playSuccess } from '@/lib/sounds';
import { successHaptic } from '@/lib/platform/native-runtime';
import { MEAL_TYPE_LABELS, type MealType } from '@shared/nutrition';

const REWARD_LIGHT_LOTTIE_URL = '/assets/RewardLight.json';

type Phase = 'idle' | 'reveal';

function mealIcon(mealType: MealType) {
  switch (mealType) {
    case 'breakfast':
      return Coffee;
    case 'lunch':
    case 'dinner':
      return UtensilsCrossed;
    case 'snack':
      return Soup;
    case 'supper':
      return Moon;
    default:
      return Leaf;
  }
}

export function NutritionMealProgress({
  reward,
  onClaimed,
  compact = false,
}: {
  reward: NutritionMealRewardStatus | null | undefined;
  onClaimed: (next: NutritionMealRewardStatus) => void;
  compact?: boolean;
}) {
  const { applyUser } = useAuth();
  const reduceMotion = Boolean(useReducedMotion());
  const [claiming, setClaiming] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [grantedLeaves, setGrantedLeaves] = useState(0);
  const [claimedLocally, setClaimedLocally] = useState(false);
  const claimOriginRef = useRef<HTMLElement | null>(null);
  const rewardCardRef = useRef<HTMLDivElement | null>(null);
  const rewardLight = useLottieAsset(REWARD_LIGHT_LOTTIE_URL, phase === 'reveal');

  const finishReveal = useCallback(() => {
    if (phase !== 'reveal' || !reward) return;
    const origin = rewardCardRef.current ?? claimOriginRef.current;
    emitLeafFlight(grantedLeaves || reward.leaves, 'leaf', origin);
    setPhase('idle');
  }, [grantedLeaves, phase, reward]);

  if (!reward || reward.total_slots === 0) return null;

  const pct = Math.round((reward.completed_count / reward.total_slots) * 100);
  const ready = reward.complete && !reward.claimed && !claimedLocally;
  const claimed = reward.claimed || claimedLocally;
  const stateClass = claimed ? ' is-claimed' : ready ? ' is-ready' : ' is-blocked';

  const onClaim = async () => {
    if (claiming || reward.claimed || claimedLocally || !reward.complete) return;
    setClaiming(true);
    try {
      const result = await claimNutritionMealReward();
      if (result.already_claimed) {
        setClaimedLocally(true);
        applyUser(result.user);
        onClaimed(result.status);
        showGameToast('Recompensa de hoje já coletada.', { variant: 'info' });
        return;
      }
      setClaimedLocally(true);
      applyUser(result.user);
      onClaimed(result.status);
      setGrantedLeaves(result.leaves);
      setPhase('reveal');
      void playSuccess();
      void successHaptic();
      const balance =
        typeof result.user.cosmeticos?.moedas === 'number'
          ? result.user.cosmeticos.moedas
          : undefined;
      window.setTimeout(() => {
        if (balance != null) {
          emitWalletChanged({
            currency: 'leaves',
            delta: result.leaves,
            balanceAfter: balance,
            source: 'nutrition_meal_reward',
          });
        }
      }, 820);
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível resgatar.'), { variant: 'error' });
    } finally {
      setClaiming(false);
    }
  };

  const title = claimed
    ? 'Recompensa de hoje coletada'
    : ready
      ? 'Dia alimentar completo!'
      : 'Refeições do dia';

  const copy = claimed
    ? 'Você já coletou as Folhas deste dia.'
    : ready
      ? 'Sua recompensa está pronta.'
      : 'Registre suas refeições para completar o dia.';

  const interactive = ready && !claiming;

  return (
    <>
      <section
        ref={claimOriginRef}
        className={`nutrition-day-meals${compact ? ' is-compact' : ''}${stateClass}`}
        aria-label="Refeições do dia"
        {...(interactive
          ? {
              role: 'button' as const,
              tabIndex: 0,
              'aria-label': `Coletar ${reward.leaves} Folhas do dia alimentar`,
              onClick: () => void onClaim(),
              onKeyDown: (event: KeyboardEvent) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  void onClaim();
                }
              },
            }
          : {})}
      >
        <header className="nutrition-day-meals__head">
          <div>
            <h3>
              <Leaf size={15} aria-hidden /> {title}
            </h3>
            {!ready && !claimed ? (
              <p className="nutrition-day-meals__sub">{copy}</p>
            ) : (
              <p className="nutrition-day-meals__sub">{copy}</p>
            )}
          </div>
          {!ready && !claimed ? (
            <span className="nutrition-day-meals__count">
              {reward.completed_count}/{reward.total_slots}
            </span>
          ) : null}
        </header>

        {!ready && !claimed ? (
          <div className="nutrition-bar nutrition-day-meals__bar" aria-hidden>
            <i style={{ width: `${pct}%` }} />
          </div>
        ) : null}

        <ul className="nutrition-day-meals__slots" aria-label="Slots do dia">
          {reward.slots.map((slot) => {
            const Icon = mealIcon(slot.meal_type);
            const state = slot.complete ? 'done' : slot.skipped ? 'skipped' : 'pending';
            return (
              <li key={slot.meal_type} className={`is-${state}`}>
                <span className="nutrition-day-meals__slot-icon" aria-hidden>
                  {slot.complete ? <Check size={12} /> : <Icon size={12} />}
                </span>
                <span>{MEAL_TYPE_LABELS[slot.meal_type]}</span>
              </li>
            );
          })}
        </ul>

        <div className="nutrition-day-meals__reward" aria-hidden={!ready && !claimed}>
          <GameLeafIcon size={16} />
          <span>
            {claimed
              ? `+${reward.leaves} Folhas coletadas`
              : ready
                ? `${reward.leaves} Folhas · toque para abrir`
                : `${reward.leaves} Folhas`}
          </span>
        </div>

        {claiming ? <p className="nutrition-day-meals__claiming">Preparando recompensa…</p> : null}
      </section>

      {phase === 'reveal'
        ? createPortal(
            <motion.div
              className="nutrition-meal-reward-overlay"
              role="dialog"
              aria-modal="true"
              aria-label={`+${grantedLeaves || reward.leaves} Folhas`}
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              onClick={finishReveal}
              onKeyDown={(event) => {
                if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  finishReveal();
                }
              }}
              tabIndex={0}
            >
              <div className="nutrition-meal-reward-overlay__light" aria-hidden>
                {rewardLight ? (
                  <MiniErrorBoundary>
                    <LottieView data={rewardLight} loop={!reduceMotion} contain />
                  </MiniErrorBoundary>
                ) : null}
              </div>
              <div ref={rewardCardRef} className="nutrition-meal-reward-overlay__card">
                <GameLeafIcon size={42} />
                <strong>+{grantedLeaves || reward.leaves} Folhas</strong>
                <span>Toque em qualquer lugar para enviar à sua carteira</span>
              </div>
            </motion.div>,
            document.body,
          )
        : null}
    </>
  );
}
