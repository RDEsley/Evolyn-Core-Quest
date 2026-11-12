import type { LucideIcon } from 'lucide-react';
import { playClick } from '@/lib/sounds';

interface Props {
  variant: 'emerald' | 'violet' | 'blue' | 'amber';
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  className?: string;
}

export function MyPlantGameButton({ variant, icon: Icon, label, onClick, disabled = false, title, className = '' }: Props) {
  return (
    <button
      type="button"
      className={['myplant-game-button', `myplant-game-button--${variant}`, className].filter(Boolean).join(' ')}
      onClick={() => {
        if (disabled) return;
        playClick();
        onClick();
      }}
      disabled={disabled}
      aria-label={label}
      title={title}
    >
      <Icon aria-hidden="true" strokeWidth={2.55} />
    </button>
  );
}
