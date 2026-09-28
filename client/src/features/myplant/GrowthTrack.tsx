import { Check, Gift, LockKeyhole } from 'lucide-react';
import type { PlantGrowthReward } from '@shared/myplant';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';

interface Props {
  growthDay: number;
  plantAgeLabel: string;
  rewards: PlantGrowthReward[];
  claimingDay: number | null;
  onClaim: (day: number, origin: HTMLElement) => void;
}

export function GrowthTrack({ growthDay, plantAgeLabel, rewards, claimingDay, onClaim }: Props) {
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
          <button
            key={reward.day}
            type="button"
            role="listitem"
            className={`myplant-growth-day myplant-growth-day--${reward.status}`}
            disabled={reward.status !== 'claimable' || claimingDay !== null}
            onClick={(event) => onClaim(reward.day, event.currentTarget)}
            aria-label={`Dia ${reward.day}. ${reward.status === 'claimable' ? 'Recompensa disponível, coletar' : reward.status === 'claimed' ? 'Recompensa coletada' : 'Recompensa bloqueada'}`}
          >
            <span>{reward.status === 'claimed' ? <Check aria-hidden /> : reward.status === 'locked' ? <LockKeyhole aria-hidden /> : <Gift aria-hidden />}</span>
            <strong>Dia {reward.day}</strong>
            <small>
              {reward.leaves > 0 ? <><GameLeafIcon size={13} /> {reward.leaves}</> : null}
              {reward.golden_leaves > 0 ? <><GoldenLeafIcon size={13} /> {reward.golden_leaves}</> : null}
            </small>
          </button>
        ))}
      </div>
      {growthDay >= 30 ? <p className="myplant-growth-complete">Sua planta está completa e continua ativa. O cuidado não termina aqui.</p> : null}
    </section>
  );
}
