import type { LucideIcon } from 'lucide-react';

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
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={title}
    >
      <span className="myplant-game-button__glow" aria-hidden="true" />
      <Icon aria-hidden="true" strokeWidth={2.55} />
    </button>
  );
}
