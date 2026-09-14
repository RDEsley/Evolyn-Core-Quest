import { useEffect, useState } from 'react';
import { Check, Coffee, Leaf, Moon, Soup, UtensilsCrossed } from 'lucide-react';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { XpBar } from '@/components/ui/XpBar';
import { requestGiftOpen, NUTRITION_GIFT_CLAIMED_EVENT } from '@/lib/daily-gift-ui';
import type { NutritionMealRewardStatus } from '@/lib/api/nutrition';
import { MEAL_TYPE_LABELS, type MealType } from '@shared/nutrition';

const GIFT_LOTTIE_URL = '/assets/Gift.json';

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

/**
 * Progresso das refeições do dia + presente independente (mesmo overlay/pool do Daily Gift).
 */
export function NutritionMealProgress({
  reward,
  onClaimed,
}: {
  reward: NutritionMealRewardStatus | null | undefined;
  onClaimed: (next: NutritionMealRewardStatus) => void;
}) {
  const giftLottie = useLottieAsset(GIFT_LOTTIE_URL);
  const [claimedLocally, setClaimedLocally] = useState(false);

  useEffect(() => {
    const onClaimedEvent = () => {
      setClaimedLocally(true);
      if (reward) {
        onClaimed({
          ...reward,
          claimed: true,
          claimed_at: reward.claimed_at ?? new Date().toISOString(),
        });
      }
    };
    window.addEventListener(NUTRITION_GIFT_CLAIMED_EVENT, onClaimedEvent);
    return () => window.removeEventListener(NUTRITION_GIFT_CLAIMED_EVENT, onClaimedEvent);
  }, [onClaimed, reward]);

  useEffect(() => {
    setClaimedLocally(Boolean(reward?.claimed));
  }, [reward?.claimed, reward?.day_key]);

  if (!reward || reward.total_slots === 0) return null;

  const claimed = reward.claimed || claimedLocally;
  const ready = reward.complete && !claimed;
  const stateClass = claimed ? ' is-claimed' : ready ? ' is-ready' : ' is-blocked';
  const giftStateClass = claimed ? ' is-claimed' : ready ? ' is-ready' : ' is-blocked';

  const title = claimed
    ? 'Presente das refeições resgatado'
    : ready
      ? 'Dia alimentar completo!'
      : 'Refeições do dia';

  const copy = claimed
    ? 'Volte amanhã para um novo ciclo.'
    : ready
      ? 'Seu presente está pronto para abrir.'
      : 'Registre ou pule as refeições planejadas.';

  return (
    <section className={`nutrition-day-meals nutrition-day-meals--gift${stateClass}`} aria-label="Refeições do dia">
      <div className="nutrition-day-meals__layout">
        <div className="nutrition-day-meals__main">
          <header className="nutrition-day-meals__head">
            <div>
              <h3>{title}</h3>
              <p className="nutrition-day-meals__sub">{copy}</p>
            </div>
            <span className="nutrition-day-meals__count">
              {reward.completed_count}/{reward.total_slots}
            </span>
          </header>

          <div className="nutrition-day-meals__progress">
            <XpBar
              value={reward.completed_count}
              max={reward.total_slots}
              variant="daily"
              label="Progresso"
              showValues
              pulseWhenFull={ready}
              hint={claimed ? 'Presente já resgatado' : undefined}
            />
          </div>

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

          <p className="nutrition-day-meals__reward-label">
            <span>Recompensa:</span>
            <strong>Presente do dia alimentar</strong>
          </p>
        </div>

        <button
          type="button"
          className={`nutrition-day-meals__gift-cta${giftStateClass}`}
          disabled={!ready}
          onClick={() => {
            if (!ready) return;
            requestGiftOpen('nutrition_day');
          }}
          aria-label={
            ready
              ? 'Abrir presente das refeições'
              : claimed
                ? 'Presente já resgatado'
                : 'Presente ainda bloqueado'
          }
        >
          <span className="nutrition-day-meals__gift-lottie" aria-hidden>
            {giftLottie ? (
              <LottieView data={giftLottie} loop={ready} contain />
            ) : (
              <span className="nutrition-day-meals__gift-skeleton" />
            )}
          </span>
          {ready ? (
            <span className="nutrition-day-meals__gift-marker is-ready" aria-hidden>
              ?
            </span>
          ) : claimed ? (
            <span className="nutrition-day-meals__gift-marker is-claimed">Resgatado</span>
          ) : null}
        </button>
      </div>
    </section>
  );
}
