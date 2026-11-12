import type { ReactNode } from 'react';
import type { EvTone } from './tone';

interface ChipProps {
  children: ReactNode;
  tone?: EvTone;
  /** soft: fundo suave na cor da área; solid: preenchido; plain: neutro. */
  variant?: 'soft' | 'solid' | 'plain';
  className?: string;
}

/** Etiqueta curta: duração, estado, contagem. */
export function Chip({ children, tone, variant = 'soft', className = '' }: ChipProps) {
  const classes = ['ev-chip', variant !== 'soft' ? `ev-chip--${variant}` : '', className]
    .filter(Boolean)
    .join(' ');
  return (
    <span className={classes} data-tone={tone}>
      {children}
    </span>
  );
}
