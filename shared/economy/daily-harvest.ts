/**
 * Colheita diária de Folhas. O sorteio roda só no servidor; a RPC
 * `claim_daily_harvest_atomic` garante uma colheita por dia e aceita até 2 dias atrás
 * (a colheita "guarda" por 3 dias contando hoje).
 */
export const HARVEST_MIN_LEAVES = 99;
export const HARVEST_MAX_LEAVES = 250;
export const HARVEST_JACKPOT_LEAVES = 500;
/** Probabilidades em pontos-base (10 000 = 100%). */
export const HARVEST_JACKPOT_BP = 200;
export const HARVEST_GOLDEN_TEN_BP = 10;
export const HARVEST_GOLDEN_THREE_BP = 300;
export const HARVEST_GOLDEN_ONE_BP = 1200;
export const HARVEST_KEEP_DAYS = 3;

export interface HarvestRoll {
  leaves: number;
  golden: number;
  jackpot: boolean;
}

/** `random` devolve um número em [0, 1); o servidor usa crypto. */
export function rollHarvest(random: () => number): HarvestRoll {
  const jackpot = Math.floor(random() * 10_000) < HARVEST_JACKPOT_BP;
  const leaves = jackpot
    ? HARVEST_JACKPOT_LEAVES
    : HARVEST_MIN_LEAVES + Math.floor(random() * (HARVEST_MAX_LEAVES - HARVEST_MIN_LEAVES + 1));
  const goldenRoll = Math.floor(random() * 10_000);
  const golden =
    goldenRoll < HARVEST_GOLDEN_TEN_BP
      ? 10
      : goldenRoll < HARVEST_GOLDEN_TEN_BP + HARVEST_GOLDEN_THREE_BP
        ? 3
        : goldenRoll < HARVEST_GOLDEN_TEN_BP + HARVEST_GOLDEN_THREE_BP + HARVEST_GOLDEN_ONE_BP
          ? 1
          : 0;
  return { leaves, golden, jackpot };
}
