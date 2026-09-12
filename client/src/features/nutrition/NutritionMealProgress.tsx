import { useRef, useState } from 'react';
import { Check, Leaf } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { claimNutritionMealReward, type NutritionMealRewardStatus } from '@/lib/api/nutrition';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { emitWalletChanged } from '@/lib/wallet-events';
import { useAuth } from '@/hooks/useAuth';
import { MEAL_TYPE_LABELS } from '@shared/nutrition';

export function NutritionMealProgress({
  reward,
  onClaimed,
}: {
  reward: NutritionMealRewardStatus | null | undefined;
  onClaimed: (next: NutritionMealRewardStatus) => void;
}) {
  const { applyUser } = useAuth();
  const [claiming, setClaiming] = useState(false);
  const claimOriginRef = useRef<HTMLDivElement | null>(null);

  if (!reward || reward.total_slots === 0) return null;

  const pct = Math.round((reward.completed_count / reward.total_slots) * 100);

  const onClaim = async () => {
    if (claiming || reward.claimed || !reward.complete) return;
    setClaiming(true);
    try {
      const result = await claimNutritionMealReward();
      applyUser(result.user);
      onClaimed(result.status);
      const leaves = result.leaves;
      emitLeafFlight(leaves, 'leaf', claimOriginRef.current);
      const balance =
        typeof result.user.cosmeticos?.moedas === 'number'
          ? result.user.cosmeticos.moedas
          : undefined;
      window.setTimeout(() => {
        if (balance != null) {
          emitWalletChanged({
            currency: 'leaves',
            delta: leaves,
            balanceAfter: balance,
            source: 'nutrition_meal_reward',
          });
        }
      }, 820);
      showGameToast(
        result.already_claimed ? 'Recompensa já resgatada hoje.' : `+${leaves} Folhas!`,
        { variant: 'success' },
      );
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível resgatar.'), { variant: 'error' });
    } finally {
      setClaiming(false);
    }
  };

  return (
    <section className="nutrition-meal-progress" aria-label="Refeições do dia">
      <header className="nutrition-section-head">
        <h3>
          <Leaf size={15} aria-hidden /> Refeições do dia
        </h3>
        <span
          className={`nutrition-status-chip ${reward.claimed ? 'is-done' : reward.complete ? 'is-soon' : ''}`}
        >
          {reward.claimed
            ? 'Concluído hoje'
            : `${reward.completed_count}/${reward.total_slots}`}
        </span>
      </header>

      <div className="nutrition-bar" aria-hidden>
        <i style={{ width: `${pct}%` }} />
      </div>

      <ul className="nutrition-meal-progress__slots">
        {reward.slots.map((slot) => (
          <li key={slot.meal_type} className={slot.complete ? 'is-done' : undefined}>
            <span className="nutrition-meal-progress__check" aria-hidden>
              {slot.complete ? <Check size={12} /> : null}
            </span>
            {MEAL_TYPE_LABELS[slot.meal_type]}
          </li>
        ))}
      </ul>

      {reward.claimed ? (
        <p className="nutrition-meal-progress__done">
          Meta do dia concluída — +{reward.leaves} Folhas.
        </p>
      ) : (
        <div ref={claimOriginRef}>
          <GameButton
            className="nutrition-meal-progress__claim"
            disabled={!reward.complete || claiming}
            onClick={() => void onClaim()}
          >
            {claiming
              ? 'Resgatando…'
              : reward.complete
                ? `Resgatar ${reward.leaves} Folhas`
                : `Complete as refeições · ${reward.leaves} Folhas`}
          </GameButton>
        </div>
      )}
    </section>
  );
}
