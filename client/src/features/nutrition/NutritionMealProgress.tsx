import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Leaf } from 'lucide-react';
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

const REWARD_LIGHT_LOTTIE_URL = '/assets/RewardLight.json';

type Phase = 'idle' | 'reveal';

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
  const stateClass = reward.claimed || claimedLocally
    ? ' is-claimed'
    : ready
      ? ' is-ready'
      : ' is-blocked';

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

  const title = reward.claimed || claimedLocally
    ? 'Recompensa de hoje coletada'
    : ready
      ? 'Dia alimentar completo!'
      : 'Refeições do dia';

  const skippedSuffix =
    reward.skipped_count > 0
      ? ` · ${reward.skipped_count} ${reward.skipped_count === 1 ? 'pulada' : 'puladas'}`
      : '';

  const progressLine = `${reward.completed_count}/${reward.total_slots} registradas${skippedSuffix}`;

  const copy = reward.claimed || claimedLocally
    ? `${progressLine} · +${reward.leaves} Folhas já suas.`
    : ready
      ? `Você cumpriu suas ${reward.total_slots} refeições. Uma recompensa está esperando por você.`
      : `${progressLine}. Continue registrando seu dia.`;

  const interactive = ready && !claiming;

  return (
    <>
      <section
        ref={claimOriginRef}
        className={`nutrition-meal-progress${compact ? ' is-compact' : ''}${stateClass}`}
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
        <header className="nutrition-section-head">
          <h3>
            <Leaf size={15} aria-hidden /> {title}
          </h3>
          <span
            className={`nutrition-status-chip ${
              reward.claimed || claimedLocally
                ? 'is-done'
                : ready
                  ? 'is-soon'
                  : ''
            }`}
          >
            {reward.claimed || claimedLocally
              ? 'Coletada'
              : reward.skipped_count > 0
                ? progressLine
                : `${reward.completed_count}/${reward.total_slots}`}
          </span>
        </header>

        <div className="nutrition-bar nutrition-meal-progress__bar" aria-hidden>
          <i style={{ width: `${pct}%` }} />
        </div>

        <p className="nutrition-meal-progress__compact-copy">{copy}</p>

        {ready ? (
          <p className="nutrition-meal-progress__ready-hint" aria-hidden>
            <GameLeafIcon size={16} /> +{reward.leaves} Folhas · toque para abrir
          </p>
        ) : null}

        {claiming ? <p className="nutrition-meal-progress__claiming">Preparando recompensa…</p> : null}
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
