import { Check, Cloud, Moon, Sun } from 'lucide-react';

interface MomentumPeriod {
  planned: number;
  done: number;
}

interface Props {
  currentPeriod: 'manha' | 'tarde' | 'noite';
  periods: {
    manha: MomentumPeriod;
    tarde: MomentumPeriod;
    noite: MomentumPeriod;
  };
}

const PERIOD_CONFIG = {
  manha: { label: 'Manhã', Icon: Sun },
  tarde: { label: 'Tarde', Icon: Cloud },
  noite: { label: 'Noite', Icon: Moon },
} as const;

export function MomentumBar({ currentPeriod, periods }: Props) {
  const keys = ['manha', 'tarde', 'noite'] as const;
  const totalPlanned = keys.reduce((s, k) => s + periods[k].planned, 0);
  if (totalPlanned === 0) return null;

  return (
    <div className="momentum-bar" role="group" aria-label="Ritmo do dia">
      {keys.map((key) => {
        const { label, Icon } = PERIOD_CONFIG[key];
        const { planned, done } = periods[key];
        const isCurrent = key === currentPeriod;
        const complete = planned > 0 && done >= planned;
        const pct = planned > 0 ? Math.min(100, Math.round((done / planned) * 100)) : 0;

        return (
          <div
            key={key}
            className={`momentum-period momentum-period--${key}${isCurrent ? ' is-current' : ''}${complete ? ' is-complete' : ''}`}
          >
            <div className="momentum-period__ambient" aria-hidden />
            <div className="momentum-period__icon-wrap">
              <Icon size={16} className="momentum-period__icon" aria-hidden />
              {complete ? <Check size={11} className="momentum-period__check" aria-hidden /> : null}
            </div>
            <p className="momentum-period__label">{label}</p>
            {planned > 0 ? (
              <>
                <div className="momentum-period__track" aria-hidden>
                  <div className="momentum-period__fill" style={{ width: `${pct}%` }} />
                </div>
                <p className="momentum-period__count">
                  {done}/{planned}
                </p>
              </>
            ) : (
              <p className="momentum-period__count momentum-period__count--empty">—</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
