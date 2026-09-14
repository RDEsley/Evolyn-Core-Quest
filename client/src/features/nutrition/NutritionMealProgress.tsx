import { useEffect, useState } from 'react';
import { Bell, Check, Coffee, HelpCircle, Leaf, Moon, Soup, UtensilsCrossed } from 'lucide-react';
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
 * Layout espelha Metas de Atividade; cor da barra e copy são de Alimentação.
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
  const [tipOpen, setTipOpen] = useState(false);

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
  const giftStateClass = claimed ? ' is-claimed' : ready ? ' is-ready' : ' is-blocked';

  const subtitle = claimed
    ? 'Presente do dia alimentar já resgatado hoje'
    : ready
      ? 'Dia alimentar completo · Presente liberado'
      : 'Registre ou pule as refeições planejadas';

  return (
    <section
      className={`nutrition-day-meals nutrition-day-meals--gift glass-card p-3.5${claimed ? ' is-claimed' : ''}${ready ? ' is-ready' : ''}`}
      aria-label="Refeições do dia"
    >
      <div className="nutrition-day-meals__head">
        <div className="min-w-0">
          <h3 className="nutrition-day-meals__title">Refeições do dia</h3>
          <p className="nutrition-day-meals__sub">{subtitle}</p>
        </div>
        <button
          type="button"
          className="nutrition-day-meals__info"
          aria-expanded={tipOpen}
          aria-controls="nutrition-day-meals-tip"
          onClick={() => setTipOpen((value) => !value)}
        >
          <HelpCircle size={16} aria-hidden />
          <span className="sr-only">Sobre as Refeições do dia</span>
        </button>
      </div>

      {tipOpen ? (
        <p id="nutrition-day-meals-tip" className="nutrition-day-meals__tip" role="note">
          Complete (ou pule) todas as refeições planejadas para liberar o Presente do dia
          alimentar. Ele é independente do Presente Diário de Atividades.
        </p>
      ) : null}

      <div
        className={`nutrition-day-meals__progress${ready ? ' is-gift-ready' : ''}${claimed ? ' is-gift-claimed' : ''}`}
      >
        <div className="nutrition-day-meals__bar-col">
          <span className={`nutrition-day-meals__ratio${ready ? ' is-ready' : ''}`}>
            {reward.completed_count}/{reward.total_slots}
          </span>
          <div className="nutrition-day-meals__bar-target">
            <XpBar
              value={reward.completed_count}
              max={reward.total_slots}
              variant="daily"
              showValues={false}
              pulseWhenFull={ready}
              hint={claimed ? 'Presente do dia alimentar já resgatado' : undefined}
            />
          </div>
        </div>
        <button
          type="button"
          className={`nutrition-day-meals__gift-cta${giftStateClass}`}
          onClick={() => {
            if (!ready) return;
            requestGiftOpen('nutrition_day');
          }}
          disabled={!ready}
          aria-disabled={!ready}
          tabIndex={ready ? 0 : -1}
          aria-label={
            ready
              ? 'Abrir presente das refeições'
              : claimed
                ? 'Presente já resgatado'
                : 'Presente ainda bloqueado'
          }
        >
          {ready ? <span className="nutrition-day-meals__gift-aura" aria-hidden /> : null}
          <span className="nutrition-day-meals__gift-lottie" aria-hidden>
            {giftLottie ? (
              <LottieView data={giftLottie} loop={ready} contain />
            ) : (
              <span className="nutrition-day-meals__gift-skeleton" />
            )}
          </span>
          {ready ? (
            <span className="nutrition-day-meals__gift-marker is-ready" aria-hidden>
              <Bell size={11} strokeWidth={2.8} />
            </span>
          ) : null}
        </button>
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
    </section>
  );
}
