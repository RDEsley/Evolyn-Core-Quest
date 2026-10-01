import { Check, Gift, LockKeyhole } from 'lucide-react';
import type { PlantGrowthReward } from '@shared/myplant';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { useReducedMotion } from 'framer-motion';

const GIFT_LOTTIE_URL = '/assets/Gift.json';

interface Props {
  growthDay: number;
  plantAgeLabel: string;
  rewards: PlantGrowthReward[];
  claimingDay: number | null;
  onClaim: (day: number, origin: HTMLElement) => void;
  onOpenGift: (day: number, origin: HTMLElement) => void;
}

export function GrowthTrack({ growthDay, plantAgeLabel, rewards, claimingDay, onClaim, onOpenGift }: Props) {
  const reduceMotion = useReducedMotion();
  const giftAnimation = useLottieAsset(GIFT_LOTTIE_URL, !reduceMotion);
  return (
    <section className="myplant-panel myplant-growth-panel" aria-labelledby="growth-track-title">
      <header>
        <div><span>Jornada de crescimento</span><h2 id="growth-track-title">30 dias de cuidado</h2></div>
        <div className="myplant-growth-panel__progress">
          <small>{plantAgeLabel}</small>
          <b>{growthDay}/30</b>
        </div>
      </header>
      <div className="myplant-growth-track" role="list">
        {rewards.map((reward) => (
          (() => {
            const isMega = reward.day === 30;
            const isGiftMilestone = reward.day === 10 || reward.day === 20;
            const label = isMega ? 'Mega Plant' : `Dia ${reward.day}`;
            const accessibleLabel = isGiftMilestone ? `Presente do dia ${reward.day}` : label;
            const state = reward.status === 'claimable'
              ? 'presente liberado, toque para colocar no jardim'
              : reward.status === 'gift_pending'
                ? 'presente disponível no jardim, toque para abrir'
                : reward.status === 'claimed' ? 'presente aberto' : 'presente bloqueado';
            return (
              <div key={reward.day} role="listitem" className="myplant-growth-track__item">
                <button
                  type="button"
                  className={`myplant-growth-day myplant-growth-day--${reward.status}${isGiftMilestone ? ' myplant-growth-day--gift-milestone' : ''}${isMega ? ' myplant-growth-day--mega' : ''}`}
                  data-reward-kind={isMega ? 'mega' : isGiftMilestone ? 'gift' : 'standard'}
                  disabled={reward.status === 'claimed' || reward.status === 'locked' || claimingDay !== null}
                  onClick={(event) => reward.status === 'gift_pending'
                    ? onOpenGift(reward.day, event.currentTarget)
                    : onClaim(reward.day, event.currentTarget)}
                  aria-label={`${accessibleLabel}. ${state}`}
                >
                  <span>{reward.status === 'claimed' ? <Check aria-hidden /> : reward.status === 'locked' ? <LockKeyhole aria-hidden /> : giftAnimation ? <LottieView data={giftAnimation} loop={false} contain /> : <Gift aria-hidden />}</span>
                  <strong>{label}</strong>
                  <small>
                    {isGiftMilestone ? <em>Presente</em> : null}
                    {reward.status === 'gift_pending' ? <em>No jardim</em> : null}
                    {reward.leaves > 0 ? <><GameLeafIcon size={13} /> {reward.leaves}</> : null}
                    {reward.golden_leaves > 0 ? <><GoldenLeafIcon size={13} /> {reward.golden_leaves}</> : null}
                  </small>
                </button>
              </div>
            );
          })()
        ))}
      </div>
      {growthDay >= 30 ? <p className="myplant-growth-complete">Sua planta está completa e continua ativa. O cuidado não termina aqui.</p> : null}
    </section>
  );
}
