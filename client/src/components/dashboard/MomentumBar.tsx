import { useEffect, useState } from 'react';
import { Check, Cloud, Moon, Sun } from 'lucide-react';
import { usePageEntranceReady } from '@/hooks/usePageEntranceReady';
import { getTodaySaoPaulo } from '@/lib/timezone';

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
  /** day_key SP; fallback = hoje local */
  dayKey?: string;
}

const PERIOD_CONFIG = {
  manha: { label: 'Manhã', Icon: Sun },
  tarde: { label: 'Tarde', Icon: Cloud },
  noite: { label: 'Noite', Icon: Moon },
} as const;

const CHECK_ANIM_SEEN_KEY = 'evolyn:home-momentum-check-anim';

function readSeenDay(): string | null {
  try {
    return localStorage.getItem(CHECK_ANIM_SEEN_KEY);
  } catch {
    return null;
  }
}

function writeSeenDay(dayKey: string) {
  try {
    localStorage.setItem(CHECK_ANIM_SEEN_KEY, dayKey);
  } catch {
    /* ignore quota / private mode */
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function MomentumBar({ currentPeriod, periods, dayKey }: Props) {
  const keys = ['manha', 'tarde', 'noite'] as const;
  const totalPlanned = keys.reduce((s, k) => s + periods[k].planned, 0);
  const pageReady = usePageEntranceReady();
  const resolvedDay = dayKey || getTodaySaoPaulo();
  const [checkAnim, setCheckAnim] = useState<'idle' | 'pop' | 'static'>(() => {
    if (typeof window === 'undefined') return 'idle';
    if (prefersReducedMotion()) return 'static';
    if (readSeenDay() === (dayKey || getTodaySaoPaulo())) return 'static';
    return 'idle';
  });

  useEffect(() => {
    if (!pageReady || checkAnim !== 'idle') return undefined;

    const reduced = prefersReducedMotion();
    const alreadySeen = readSeenDay() === resolvedDay;

    if (reduced || alreadySeen) {
      setCheckAnim('static');
      if (!alreadySeen) writeSeenDay(resolvedDay);
      return undefined;
    }

    // Home já carregou + entrance pronto — pop curto só na 1ª visita do dia.
    const timer = window.setTimeout(() => {
      setCheckAnim('pop');
      writeSeenDay(resolvedDay);
    }, 80);

    return () => window.clearTimeout(timer);
  }, [checkAnim, pageReady, resolvedDay]);

  if (totalPlanned === 0) return null;

  return (
    <div className="momentum-bar" role="group" aria-label="Ritmo do dia">
      {keys.map((key) => {
        const { label, Icon } = PERIOD_CONFIG[key];
        const { planned, done } = periods[key];
        const isCurrent = key === currentPeriod;
        const complete = planned > 0 && done >= planned;
        const pct = planned > 0 ? Math.min(100, Math.round((done / planned) * 100)) : 0;
        const showCheck = complete && checkAnim !== 'idle';
        const popCheck = showCheck && checkAnim === 'pop';

        return (
          <div
            key={key}
            className={`momentum-period momentum-period--${key}${isCurrent ? ' is-current' : ''}${complete ? ' is-complete' : ''}`}
          >
            <div className="momentum-period__ambient" aria-hidden />
            {showCheck ? (
              <span
                className={`momentum-period__check${popCheck ? ' is-pop' : ''}`}
                aria-hidden
              >
                <Check size={10} strokeWidth={3} />
              </span>
            ) : null}
            <div className="momentum-period__icon-wrap">
              <Icon size={16} className="momentum-period__icon" aria-hidden />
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
