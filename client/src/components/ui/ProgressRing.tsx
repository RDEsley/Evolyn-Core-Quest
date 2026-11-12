import type { ReactNode } from 'react';
import type { EvTone } from './tone';

interface ProgressRingProps {
  /** Progresso de 0 a 1. Valores fora do intervalo são limitados. */
  value: number;
  size?: number;
  stroke?: number;
  tone?: EvTone;
  /** Conteúdo no centro (número, ícone). */
  children?: ReactNode;
  /** Descrição para leitores de tela, por exemplo "4 de 7 blocos". */
  label?: string;
  className?: string;
}

/** Anel de progresso. Sem label ele é decorativo. */
export function ProgressRing({
  value,
  size = 64,
  stroke = 7,
  tone,
  children,
  label,
  className = '',
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <span
      className={`ev-ring${className ? ` ${className}` : ''}`}
      data-tone={tone}
      style={{ width: size, height: size }}
      role={label ? 'progressbar' : undefined}
      aria-label={label}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      aria-valuenow={label ? Math.round(clamped * 100) : undefined}
      aria-hidden={label ? undefined : true}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} focusable="false">
        <circle className="ev-ring__track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} />
        <circle
          className="ev-ring__value"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
        />
      </svg>
      {children != null ? <span className="ev-ring__label">{children}</span> : null}
    </span>
  );
}
