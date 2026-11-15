/**
 * Colheita do dia. Uma por dia (horário de São Paulo), sem acumular: o que não for
 * colhido até 00:00 se perde e a próxima já vem com um sorteio novo.
 * Cada colheita traz UMA recompensa: Folhas (quase sempre) ou Folhas douradas (raro).
 * O sorteio roda só no servidor (`claim_daily_harvest_v2` confere os limites).
 */
export const HARVEST_LEAVES_MIN = 9;
export const HARVEST_LEAVES_MAX = 99;
/** Curva: quanto maior o número, mais difícil (9 é comum, 99 é raríssimo). */
export const HARVEST_LEAVES_CURVE = 2.6;
export const HARVEST_GOLDEN_MIN = 2;
export const HARVEST_GOLDEN_MAX = 10;
export const HARVEST_JACKPOT_LEAVES = 200;
export const HARVEST_JACKPOT_GOLDEN = 20;
/** Probabilidades em partes por milhão (1_000_000 = 100%). */
export const HARVEST_JACKPOT_PPM = 100; // 0,01%
export const HARVEST_GOLDEN_PPM = 10_000; // 1%

export type HarvestKind = 'leaves' | 'golden';

export interface HarvestRoll {
  kind: HarvestKind;
  leaves: number;
  golden: number;
  jackpot: boolean;
}

/** `random` devolve um número em [0, 1); o servidor usa crypto. */
export function rollHarvest(random: () => number): HarvestRoll {
  const roll = Math.floor(random() * 1_000_000);
  if (roll < HARVEST_JACKPOT_PPM) {
    // Jackpot: metade das vezes douradas, metade Folhas.
    return random() < 0.5
      ? { kind: 'golden', leaves: 0, golden: HARVEST_JACKPOT_GOLDEN, jackpot: true }
      : { kind: 'leaves', leaves: HARVEST_JACKPOT_LEAVES, golden: 0, jackpot: true };
  }
  if (roll < HARVEST_JACKPOT_PPM + HARVEST_GOLDEN_PPM) {
    const span = HARVEST_GOLDEN_MAX - HARVEST_GOLDEN_MIN + 1;
    const golden = HARVEST_GOLDEN_MIN + Math.min(span - 1, Math.floor(span * random() ** 2));
    return { kind: 'golden', leaves: 0, golden, jackpot: false };
  }
  const span = HARVEST_LEAVES_MAX - HARVEST_LEAVES_MIN + 1;
  const leaves = HARVEST_LEAVES_MIN + Math.min(span - 1, Math.floor(span * random() ** HARVEST_LEAVES_CURVE));
  return { kind: 'leaves', leaves, golden: 0, jackpot: false };
}
