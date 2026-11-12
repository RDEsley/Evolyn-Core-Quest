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
      className="ev-seg"
      buttonClassName="ev-seg__item"
      items={[
        { id: 'train', label: <><CalendarDays size={16} aria-hidden />Hoje</> },
        { id: 'customize', label: <><Bookmark size={16} aria-hidden />Treinos</> },
        { id: 'library', label: <><BookOpen size={16} aria-hidden />Biblioteca</> },
      ]}
    />
  );
}
