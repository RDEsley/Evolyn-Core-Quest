import './garden-collection.css';
import { useEffect, useRef } from 'react';
import { Check, Gift, LockKeyhole } from 'lucide-react';
import { isPlantGrowthGiftMilestone, type PlantGrowthReward } from '@shared/myplant';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { useReducedMotion } from 'framer-motion';
import { playClick } from '@/lib/sounds';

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
  const trackRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let visible = true;
    const sync = () => { track.dataset.motion = visible && document.visibilityState !== 'hidden' ? 'active' : 'paused'; };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    observer?.observe(track);
    document.addEventListener('visibilitychange', sync); sync();
    return () => { observer?.disconnect(); document.removeEventListener('visibilitychange', sync); };
  }, []);
  const reduceMotion = useReducedMotion();
  const hasAvailableGiftMilestone = rewards.some((reward) =>
    isPlantGrowthGiftMilestone(reward.day) && (reward.status === 'claimable' || reward.status === 'gift_pending'),
  );
  const giftAnimation = useLottieAsset(GIFT_LOTTIE_URL, !reduceMotion && hasAvailableGiftMilestone);
  return (
    <section ref={trackRef} className="myplant-panel myplant-growth-panel" aria-labelledby="growth-track-title">
      <header>
        <div><span>Jornada de crescimento</span><h2 id="growth-track-title">30 dias de cuidado</h2></div>
        <div className="myplant-growth-panel__progress">
          <small>Dias de cuidado</small>
          <b>{growthDay}/30</b>
        </div>
      </header>
      <p className="myplant-growth-panel__age">{plantAgeLabel} · Cada dia de cuidado avança a jornada.</p>
      <div className="myplant-growth-panel__meter" role="progressbar" aria-label="Jornada de cuidado" aria-valuemin={0} aria-valuemax={30} aria-valuenow={growthDay}>
        <span style={{ width: `${Math.min(100, growthDay / 30 * 100)}%` }} />
      </div>
      <div className="myplant-growth-track" role="list">
        {rewards.map((reward) => (
          (() => {
            const isMega = reward.day === 30;
            const isGiftMilestone = isPlantGrowthGiftMilestone(reward.day);
            const isLegacyPendingGift = reward.status === 'gift_pending' && !isGiftMilestone;
            const isGiftReward = isGiftMilestone || isLegacyPendingGift;
            const label = `Dia ${reward.day}`;
            const accessibleLabel = isGiftReward ? `Presente do dia ${reward.day}` : label;
            const state = reward.status === 'claimable'
              ? isGiftMilestone ? 'presente liberado, toque para colocar no jardim' : 'recompensa pronta, toque para coletar'
              : reward.status === 'gift_pending'
                ? 'presente disponível no jardim, toque para abrir'
                : reward.status === 'claimed'
                  ? isGiftReward ? 'presente aberto' : 'recompensa coletada'
                  : isGiftMilestone ? 'presente bloqueado' : 'recompensa bloqueada';
            const icon = reward.status === 'claimed'
              ? <Check aria-hidden />
              : reward.status === 'locked'
                ? <LockKeyhole aria-hidden />
                : isGiftMilestone
                  ? giftAnimation ? <LottieView data={giftAnimation} loop={false} contain /> : <Gift aria-hidden />
                  : isLegacyPendingGift
                    ? <Gift aria-hidden />
                    : reward.golden_leaves > 0
                      ? <GoldenLeafIcon size={20} />
                      : <GameLeafIcon size={20} />;
            return (
              <div key={reward.day} role="listitem" className="myplant-growth-track__item">
                <button
                  type="button"
                  className={`myplant-growth-day myplant-growth-day--${reward.status}${isGiftMilestone ? ' myplant-growth-day--gift-milestone' : ''}${isMega ? ' myplant-growth-day--mega' : ''}`}
                  data-reward-kind={isMega ? 'mega' : isGiftMilestone ? 'gift' : isLegacyPendingGift ? 'legacy-gift' : 'standard'}
                  disabled={reward.status === 'claimed' || reward.status === 'locked' || claimingDay !== null}
                  onClick={(event) => {
                    if (reward.status !== 'gift_pending') playClick();
                    if (reward.status === 'gift_pending') onOpenGift(reward.day, event.currentTarget);
                    else onClaim(reward.day, event.currentTarget);
                  }}
                  aria-label={`${accessibleLabel}. ${state}`}
                >
                  <span>{icon}</span>
                  <strong>{label}</strong>
                  <small>
                    {isGiftReward ? <Gift size={16} aria-hidden /> : null}
                    {reward.status === 'gift_pending' ? <em>No jardim</em> : null}
                    {!isGiftReward && reward.leaves > 0 ? <><GameLeafIcon size={13} /> {reward.leaves}</> : null}
                    {!isGiftReward && reward.golden_leaves > 0 ? <><GoldenLeafIcon size={13} /> {reward.golden_leaves}</> : null}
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
