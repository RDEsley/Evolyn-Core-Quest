import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { playClick } from '@/lib/sounds';
import type { EvTone } from './tone';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  /** solid usa a cor da área; soft é neutro; ghost só tem contorno. */
  variant?: 'solid' | 'soft' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  tone?: EvTone;
  block?: boolean;
  /** Botão quadrado só com ícone. Informe aria-label. */
  icon?: boolean;
  round?: boolean;
}

/** Botão do tema novo: tem relevo e afunda ao tocar. */
export function Button({
  children,
  variant = 'solid',
  size = 'md',
  tone,
  block = false,
  icon = false,
  round = false,
  className = '',
  type = 'button',
  onClick,
  ...props
}: ButtonProps) {
  const classes = [
    'ev-btn',
    variant !== 'solid' ? `ev-btn--${variant}` : '',
    size !== 'md' ? `ev-btn--${size}` : '',
    block ? 'ev-btn--block' : '',
    icon ? 'ev-btn--icon' : '',
    round ? 'ev-btn--round' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      className={classes}
      data-tone={tone}
      onClick={(event) => {
        playClick();
        onClick?.(event);
      }}
      {...props}
    >
      {children}
    </button>
  );
}
