import { BookOpen, Bookmark, CalendarDays } from 'lucide-react';
import { GameTabs } from '@/components/ui/GameTabs';

export type BuilderTab = 'train' | 'customize' | 'library';

interface Props {
  active: BuilderTab;
  onChange: (tab: BuilderTab) => void;
}

export function BuilderTabs({ active, onChange }: Props) {
  return (
    <GameTabs
      id="builder"
      label="Modo do treino"
      value={active}
      onChange={(id) => onChange(id as BuilderTab)}
      className="flex gap-2"
      buttonClassName="game-tab flex min-w-0 flex-1 items-center justify-center gap-1 px-2 text-xs sm:text-sm"
      items={[
        { id: 'train', label: <><CalendarDays size={18} aria-hidden />Hoje</> },
        { id: 'customize', label: <><Bookmark size={18} aria-hidden />Meus treinos</> },
        { id: 'library', label: <><BookOpen size={18} aria-hidden />Biblioteca</> },
      ]}
    />
  );
}
