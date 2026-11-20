/**
 * Presente das metas do dia (a "caixa"). Cada presente sorteia uma raridade de borda de perfil
 * ou, no resto das vezes, Folhas. Probabilidades em partes por milhão (1_000_000 = 100%).
 * Presentes não dão mais Folhas douradas, XP nem Folga.
 */
import type { CosmeticRarity } from '../types/index.js';

export type LootRarity = Extract<CosmeticRarity, 'comum' | 'raro' | 'epico' | 'lendario' | 'secreto'>;

export const LOOT_RARITY_PPM: ReadonlyArray<{ rarity: LootRarity; ppm: number }> = [
  { rarity: 'secreto', ppm: 10 }, // 0,001%
  { rarity: 'lendario', ppm: 5_000 }, // 0,5%
  { rarity: 'epico', ppm: 50_000 }, // 5%
  { rarity: 'raro', ppm: 150_000 }, // 15%
  { rarity: 'comum', ppm: 350_000 }, // 35%
];

/** Sorteio à parte: o pet secreto (Violinista) sai em 0,001% dos presentes. */
export const LOOT_SECRET_PET_PPM = 10;

/** Quando sai Folhas (o resto, ~44,5%): por recompensa; presente épico = 3 sorteios (máx. 165), lendário = 4 (máx. 220). */
export const LOOT_LEAVES_MIN = 10;
export const LOOT_LEAVES_MAX = 55;

/** Borda repetida (a pessoa já tem todas daquela raridade) vira Folhas. */
export const LOOT_DUPLICATE_LEAVES: Record<LootRarity, number> = {
  comum: 40,
  raro: 55,
  epico: 600,
  lendario: 2_000,
  secreto: 10_000,
};

export const LOOT_RARITY_LABEL: Record<LootRarity, string> = {
  comum: 'Comum',
  raro: 'Rara',
  epico: 'Épica',
  lendario: 'Lendária',
  secreto: 'Secreta',
};

/** Ordem de exibição: da mais comum para a mais rara. */
export const LOOT_RARITY_ORDER: readonly LootRarity[] = ['comum', 'raro', 'epico', 'lendario', 'secreto'];

/** Raridade sorteada para um número em [0, 1_000_000), ou null quando o presente é de Folhas. */
export function lootRarityFromRoll(rollPpm: number): LootRarity | null {
  let cursor = 0;
  for (const band of LOOT_RARITY_PPM) {
    cursor += band.ppm;
    if (rollPpm < cursor) return band.rarity;
  }
  return null;
}
