import { Bookmark, CalendarDays } from 'lucide-react';

export type BuilderTab = 'train' | 'customize';

interface Props {
  active: BuilderTab;
  onChange: (tab: BuilderTab) => void;
}

export function BuilderTabs({ active, onChange }: Props) {
  return (
    <div className="flex gap-2" role="tablist" aria-label="Modo do treino">
      <button
        type="button"
        role="tab"
        aria-selected={active === 'train'}
        id="builder-tab-train"
        aria-controls="builder-panel-train"
        className={`game-tab flex items-center justify-center gap-2${active === 'train' ? ' game-tab--active' : ''}`}
        onClick={() => onChange('train')}
      >
        <CalendarDays size={16} aria-hidden />
        Hoje
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={active === 'customize'}
        id="builder-tab-customize"
        aria-controls="builder-panel-customize"
        className={`game-tab flex items-center justify-center gap-2${active === 'customize' ? ' game-tab--active' : ''}`}
        onClick={() => onChange('customize')}
      >
        <Bookmark size={16} aria-hidden />
        Meus treinos
      </button>
    </div>
  );
}
