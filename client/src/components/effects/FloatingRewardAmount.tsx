import { useEffect, useState, type CSSProperties } from 'react';

export type FloatingRewardType = 'xp' | 'leaves' | 'golden' | 'generic';

export interface FloatingRewardAmountProps {
  amount: number;
  rewardType: FloatingRewardType;
  reduceMotion?: boolean;
  /** Stagger for sequential Mega / multi-drop reveals. */
  delayMs?: number;
  offsetX?: number;
  offsetY?: number;
  className?: string;
  active?: boolean;
  suffix?: string;
}

const COUNT_MS = 750;
const HOLD_MS = 280;
const FLOAT_MS = 1_250;

function useCountUp(target: number, active: boolean, reduceMotion: boolean): number {
  const [value, setValue] = useState(reduceMotion || !active ? target : 0);

  useEffect(() => {
    if (!active) {
      setValue(0);
      return;
    }
    if (reduceMotion || target <= 0) {
      setValue(target);
      return;
    }
    setValue(0);
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / COUNT_MS);
      const eased = 1 - (1 - progress) ** 3;
      setValue(Math.round(target * eased));
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [active, reduceMotion, target]);

  return value;
}

/**
 * Feedback visual curto: só `+N`, count-up → hold → float/fade.
 * Valor deve ser o amount real do servidor — sem RNG no client.
 */
export function FloatingRewardAmount({
  amount,
  rewardType,
  reduceMotion = false,
  delayMs = 0,
  offsetX = 0,
  offsetY = 0,
  className,
  active = true,
  suffix = '',
}: FloatingRewardAmountProps) {
  const safeAmount = Math.max(0, Math.floor(Number(amount) || 0));
  const [started, setStarted] = useState(reduceMotion || delayMs <= 0);
  const counted = useCountUp(safeAmount, active && started && safeAmount > 0, reduceMotion);

  useEffect(() => {
    if (!active || delayMs <= 0) {
      setStarted(true);
      return;
    }
    setStarted(false);
    const id = window.setTimeout(() => setStarted(true), delayMs);
    return () => window.clearTimeout(id);
  }, [active, delayMs, safeAmount]);

  if (!active || safeAmount <= 0) return null;

  const motionClass = reduceMotion
    ? 'floating-reward-amount--static'
    : started
      ? 'floating-reward-amount--play'
      : 'floating-reward-amount--wait';

  return (
    <span
      className={[
        'floating-reward-amount',
        `floating-reward-amount--${rewardType}`,
        motionClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        '--floating-reward-x': `${offsetX}px`,
        '--floating-reward-y': `${offsetY}px`,
        '--floating-reward-count-ms': `${COUNT_MS}ms`,
        '--floating-reward-hold-ms': `${HOLD_MS}ms`,
        '--floating-reward-float-ms': `${FLOAT_MS}ms`,
      } as CSSProperties}
      aria-hidden
      data-reward-type={rewardType}
      data-reward-amount={safeAmount}
    >
      +{started ? counted : 0}{suffix}
    </span>
  );
}

export interface FloatingRewardBurstItem {
  key: string;
  amount: number;
  rewardType: FloatingRewardType;
}

/** Números sequenciais para Mega / múltiplos drops — sem sobrepor no mesmo pixel. */
export function FloatingRewardBurst({
  items,
  reduceMotion = false,
  staggerMs = 420,
}: {
  items: FloatingRewardBurstItem[];
  reduceMotion?: boolean;
  staggerMs?: number;
}) {
  const visible = items.filter((item) => item.amount > 0);
  if (visible.length === 0) return null;

  return (
    <div className="floating-reward-burst" aria-hidden>
      {visible.map((item, index) => {
        const fan = visible.length > 1 ? (index - (visible.length - 1) / 2) * 36 : 0;
        const lift = visible.length > 1 ? index * -10 : 0;
        return (
          <FloatingRewardAmount
            key={item.key}
            amount={item.amount}
            rewardType={item.rewardType}
            reduceMotion={reduceMotion}
            delayMs={reduceMotion ? 0 : index * staggerMs}
            offsetX={fan}
            offsetY={lift}
          />
        );
      })}
    </div>
  );
}
