interface GameSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function GameSwitch({ checked, onCheckedChange, ariaLabel, disabled = false, id, className = '' }: GameSwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`game-switch${checked ? ' is-on' : ''} ${className}`.trim()}
      onClick={() => onCheckedChange(!checked)}
    >
      <span className="game-switch__track" aria-hidden><span className="game-switch__thumb" /></span>
    </button>
  );
}
