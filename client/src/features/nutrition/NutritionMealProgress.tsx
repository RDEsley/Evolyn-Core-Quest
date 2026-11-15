import { useEffect, useState } from 'react';
import { Check, Coffee, HelpCircle, Leaf, Moon, Soup, UtensilsCrossed } from 'lucide-react';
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
  const cancelled = !claimed && reward.skipped_count > 0;
  const ready = reward.complete && !claimed;
  const giftStateClass = claimed ? ' is-claimed' : cancelled ? ' is-cancelled' : ready ? ' is-ready' : ' is-blocked';

  const subtitle = claimed
    ? 'Presente do dia alimentar já resgatado hoje'
    : cancelled
      ? 'Uma refeição foi pulada. O presente de hoje não será liberado.'
    : ready
      ? 'Dia alimentar completo · Presente liberado'
      : 'Registre as refeições planejadas para liberar o presente';

  return (
    <section
      className={`nutrition-day-meals nutrition-day-meals--gift glass-card p-3.5${claimed ? ' is-claimed' : ''}${cancelled ? ' is-cancelled' : ''}${ready ? ' is-ready' : ''}`}
      aria-label="Refeições do dia"
    >
      <div className="nutrition-day-meals__head">
        <div className="min-w-0">
          <h3 className="nutrition-day-meals__title">{cancelled ? 'Meta alimentar interrompida' : 'Refeições do dia'}</h3>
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
          Registre ao menos um item em cada refeição planejada para liberar o Presente do dia
          alimentar. Pular uma refeição não aumenta o progresso. Ele é independente do Presente Diário de Atividades.
        </p>
      ) : null}

      <div
        className={`nutrition-day-meals__progress${ready ? ' is-gift-ready' : ''}${claimed ? ' is-gift-claimed' : ''}${cancelled ? ' is-gift-cancelled' : ''}`}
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
            // Mesmo presente da meta "Alimentação" do Início: um só por dia.
            requestGiftOpen('goal:alimentacao');
          }}
          disabled={!ready}
          aria-disabled={!ready}
          tabIndex={ready ? 0 : -1}
          aria-label={
            ready
              ? 'Abrir presente das refeições'
              : claimed
                ? 'Presente já resgatado'
                : cancelled
                  ? 'Presente indisponível porque uma refeição foi pulada'
                : 'Presente ainda bloqueado'
          }
        >
          {ready ? <span className="nutrition-day-meals__gift-aura" aria-hidden /> : null}
          {cancelled ? (
            <span className="nutrition-day-meals__broken-gift" aria-hidden>
              <svg viewBox="0 0 48 48" fill="none">
                <path d="M11 19h26v19H11zM8 14h32v7H8zM24 14v24M24 14c-8 0-11-2-10-6 1-4 7-2 10 6Zm0 0c8 0 11-2 10-6-1-4-7-2-10 6Z" />
                <path className="nutrition-day-meals__crack" d="m25 19-4 7 5 2-4 10" />
              </svg>
              <i />
              <i />
            </span>
          ) : (
            <span className="nutrition-day-meals__gift-lottie" aria-hidden>
              {giftLottie ? (
                <LottieView data={giftLottie} loop={ready} contain />
              ) : (
                <span className="nutrition-day-meals__gift-skeleton" />
              )}
            </span>
          )}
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
