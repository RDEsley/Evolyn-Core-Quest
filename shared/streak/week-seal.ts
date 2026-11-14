/** Selo da semana: bronze ao bater a meta, prata com 2 dias a mais, ouro com os 7 dias. */
export type WeekSeal = 'bronze' | 'prata' | 'ouro';

export const WEEK_SEAL_LABEL: Record<WeekSeal, string> = {
  bronze: 'Selo bronze',
  prata: 'Selo prata',
  ouro: 'Selo ouro',
};

export function weekSeal(activeDays: number, goal: number): WeekSeal | null {
  const days = Math.max(0, Math.min(7, Math.floor(activeDays)));
  const target = Math.max(1, Math.min(7, Math.floor(goal)));
  if (days >= 7) return 'ouro';
  if (days >= Math.min(7, target + 2)) return 'prata';
  if (days >= target) return 'bronze';
  return null;
}

/** Quantos dias faltam para o próximo selo (null quando já é ouro). */
export function nextWeekSeal(activeDays: number, goal: number): { seal: WeekSeal; missing: number } | null {
  const days = Math.max(0, Math.min(7, Math.floor(activeDays)));
  const target = Math.max(1, Math.min(7, Math.floor(goal)));
  const steps: Array<[WeekSeal, number]> = [
    ['bronze', target],
    ['prata', Math.min(7, target + 2)],
    ['ouro', 7],
  ];
  for (const [seal, need] of steps) {
    if (days < need) return { seal, missing: need - days };
  }
  return null;
}
