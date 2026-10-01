import type { ReactNode, KeyboardEvent } from 'react';
import { getGameTabId, getGameTabPanelId } from '@/lib/game-tab-ids';
import { playTabSwitch } from '@/lib/sounds';

export interface GameTabItem {
  id: string;
  label: ReactNode;
}

interface Props {
  id: string;
  label: string;
  items: GameTabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  buttonClassName?: string;
  activeClassName?: string;
}

/** Shared accessible tablist with roving focus and standard arrow/Home/End keys. */
export function GameTabs({
  id,
  label,
  items,
  value,
  onChange,
  className = 'flex gap-2',
  buttonClassName = 'game-tab',
  activeClassName = 'game-tab--active',
}: Props) {
  const changeTab = (nextValue: string) => {
    if (nextValue === value) return;
    playTabSwitch();
    onChange(nextValue);
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const selectedIndex = items.findIndex((item) => item.id === value);
    if (selectedIndex < 0 || items.length < 2) return;

    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (selectedIndex + 1) % items.length;
    if (event.key === 'ArrowLeft') nextIndex = (selectedIndex - 1 + items.length) % items.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = items.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    changeTab(items[nextIndex].id);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]
      ?.focus();
  };

  return (
    <div className={className} role="tablist" aria-label={label} aria-orientation="horizontal">
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            id={getGameTabId(id, item.id)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={getGameTabPanelId(id, item.id)}
            tabIndex={selected ? 0 : -1}
            className={`${buttonClassName}${selected && activeClassName ? ` ${activeClassName}` : ''}`}
            onClick={() => changeTab(item.id)}
            onKeyDown={handleKeyDown}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
