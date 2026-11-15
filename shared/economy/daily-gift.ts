/**
 * Presente Diário (RNG server-side).
 * Desbloqueia quando activity_pontos_hoje >= ACTIVITY_META_POINTS_TARGET.
 * Probabilidades em basis points (1 bp = 0.01%); somam 10_000 (= 100%).
 */

export const DAILY_GIFT_XP_AMOUNTS = [25, 35, 50] as const;
export const DAILY_GIFT_LEAVES_MIN = 40;
export const DAILY_GIFT_LEAVES_MAX = 120;
export const DAILY_GIFT_GOLDEN_MIN = 1;
export const DAILY_GIFT_GOLDEN_MAX = 3;
export const DAILY_GIFT_FROZEN_COUNT = 1;
/** Quem já está com o estoque de Folgas cheio recebe isto no lugar. */
export const DAILY_GIFT_FROZEN_FALLBACK_LEAVES = 300;
/** Fallback quando o pool secreto está vazio (tudo já possuído). */
export const DAILY_GIFT_SECRET_FALLBACK_GOLDEN = 100;
/** Fallback quando o pool mítico de títulos está vazio. */
export const DAILY_GIFT_MYTHIC_FALLBACK_LEAVES = 1000;

export type DailyGiftRewardType =
  | 'xp'
  | 'leaves'
  | 'frozen'
  | 'golden'
  | 'legendary_border'
  | 'mythic_title'
  | 'secret'
  /** Borda de perfil sorteada no presente (caixa). */
  | 'border'
  /** Pet secreto sorteado no presente; `cosmetic_id` é a chave `pet_<id>`. */
  | 'pet';

/** Faixas cumulativas em basis points [0, 10000). */
export const DAILY_GIFT_BANDS: ReadonlyArray<{ type: DailyGiftRewardType; endBp: number }> = [
  { type: 'xp', endBp: 5500 }, // 55%
  { type: 'leaves', endBp: 9400 }, // +39%
  { type: 'frozen', endBp: 9600 }, // +2% (uma Folga vale 1.500 Folhas na loja)
  { type: 'golden', endBp: 9800 }, // +2%
  { type: 'legendary_border', endBp: 9900 }, // +1%
  { type: 'mythic_title', endBp: 9990 }, // +0.9%
  { type: 'secret', endBp: 10_000 }, // +0.1%
];

export interface DailyGiftRewardPayload {
  type: DailyGiftRewardType;
  xp?: number;
  leaves?: number;
  golden?: number;
  frozen?: number;
  cosmetic_id?: string;
  /** Raridade da borda sorteada (também quando ela veio repetida e virou Folhas). */
  rarity?: 'comum' | 'raro' | 'epico' | 'lendario' | 'secreto';
  /** Indica fallback quando o pool cosmético estava vazio. */
  fallback?: boolean;
}

export function dailyGiftTypeFromRoll(
  rollBp: number,
  options: { allowXp?: boolean } = {},
): DailyGiftRewardType {
  const allowXp = options.allowXp !== false;
  const safe = Math.max(0, Math.min(9999, Math.floor(rollBp)));

  if (allowXp) {
    for (const band of DAILY_GIFT_BANDS) {
      if (safe < band.endBp) return band.type;
    }
    return 'secret';
  }

  // Renormaliza pesos relativos excluindo XP (sem while infinito).
  const weighted: Array<{ type: DailyGiftRewardType; weight: number }> = [];
  let prev = 0;
  for (const band of DAILY_GIFT_BANDS) {
    const weight = band.endBp - prev;
    prev = band.endBp;
    if (band.type === 'xp' || weight <= 0) continue;
    weighted.push({ type: band.type, weight });
  }
  const total = weighted.reduce((sum, row) => sum + row.weight, 0);
  if (total <= 0) return 'leaves';

  let cursor = (safe / 10_000) * total;
  for (const row of weighted) {
    cursor -= row.weight;
    if (cursor < 0) return row.type;
  }
  return weighted[weighted.length - 1]!.type;
}
