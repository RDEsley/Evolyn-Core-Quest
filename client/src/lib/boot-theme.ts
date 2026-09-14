import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';

export type BootThemeId = 'default' | 'halloween';

/** Assets fornecidos pelo mantenedor — JPEG (não regenerar / não editar). */
export const BOOT_BACKGROUND_SRC: Record<BootThemeId, string> = {
  default: '/media/boot/evolyn-initialization.jpg',
  halloween: '/media/boot/evolyn-initialization-halloween.jpg',
};

/**
 * Halloween boot: 24 out 00:00 → 1 nov 23:59 (civil America/Sao_Paulo).
 * Comparação por day_key YYYY-MM-DD no ano corrente.
 */
export function isHalloweenBootWindow(now = new Date()): boolean {
  const dayKey = getTodaySaoPaulo(now);
  const year = dayKey.slice(0, 4);
  return dayKey >= `${year}-10-24` && dayKey <= `${year}-11-01`;
}

export function resolveBootTheme(now = new Date()): BootThemeId {
  return isHalloweenBootWindow(now) ? 'halloween' : 'default';
}

export function resolveBootBackgroundSrc(now = new Date()): string {
  return BOOT_BACKGROUND_SRC[resolveBootTheme(now)];
}
