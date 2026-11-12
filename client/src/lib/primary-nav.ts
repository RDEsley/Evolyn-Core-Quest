import { CalendarDays, Dumbbell, Home, UserRound, Utensils, type LucideIcon } from 'lucide-react';
import type { EvTone } from '@/components/ui/tone';

export interface PrimaryNavItem {
  to: string;
  icon: LucideIcon;
  label: string;
  tone: EvTone;
}

/** Ordem do menu: Início · Rotina · Treino · Alimentação · Perfil. */
export const PRIMARY_NAV_ITEMS: readonly PrimaryNavItem[] = [
  { to: '/', icon: Home, label: 'Início', tone: 'brand' },
  { to: '/rotina', icon: CalendarDays, label: 'Rotina', tone: 'rotina' },
  { to: '/treino', icon: Dumbbell, label: 'Treino', tone: 'treino' },
  { to: '/alimentacao', icon: Utensils, label: 'Alimentação', tone: 'alimentacao' },
  { to: '/perfil', icon: UserRound, label: 'Perfil', tone: 'social' },
];

/** Item do menu ativo para a rota atual (subpáginas contam para o item pai). */
export function primaryNavIndex(pathname: string): number {
  if (pathname === '/') return 0;
  return PRIMARY_NAV_ITEMS.findIndex(
    (item) => item.to !== '/' && (pathname === item.to || pathname.startsWith(`${item.to}/`)),
  );
}
