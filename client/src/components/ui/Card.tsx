import type { HTMLAttributes, ReactNode } from 'react';
import type { EvArt, EvTone } from './tone';

interface CardProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  as?: 'div' | 'section' | 'article' | 'li';
  /** Cor da área. Sozinha não pinta nada: combine com variant "tinted" ou "solid". */
  tone?: EvTone;
  variant?: 'plain' | 'raised' | 'tinted' | 'solid';
  art?: EvArt;
  /** Brilho que atravessa o cartão, para algo pronto para coletar. */
  shine?: boolean;
}

/** Cartão do tema novo. Cor por área e arte de fundo opcionais. */
export function Card({
  children,
  as: Tag = 'div',
  tone,
  variant = 'plain',
  art,
  shine = false,
  className = '',
  ...props
}: CardProps) {
  const classes = [
    'ev-card',
    variant !== 'plain' ? `ev-card--${variant}` : '',
    art ? `ev-art ev-art--${art}` : '',
    shine ? 'ev-shine' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Tag className={classes} data-tone={tone} {...props}>
      {children}
    </Tag>
  );
}
