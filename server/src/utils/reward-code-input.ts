/** Validação do formulário de novo código de recompensa (/admin). */

export interface RewardCodeInsert {
  code: string;
  leaves: number;
  golden: number;
  xp: number;
  frozen: number;
  max_uses: number | null;
  expires_at: string | null;
  note: string | null;
}

const LIMITS = { leaves: 100_000, golden: 1_000, xp: 100_000, frozen: 10 } as const;

function amount(raw: unknown, max: number): number | null {
  if (raw == null || raw === '') return 0;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0 || value > max) return null;
  return value;
}

export function parseRewardCodeInput(
  raw: unknown,
  now = new Date(),
): { ok: true; value: RewardCodeInsert } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Pedido inválido.' };
  const body = raw as Record<string, unknown>;
  const code = typeof body.code === 'string' ? body.code.trim().toLowerCase() : '';
  if (!/^[a-z0-9]{3,32}$/.test(code)) {
    return { ok: false, error: 'O código precisa ter de 3 a 32 letras ou números, sem espaços.' };
  }

  const values = {} as Record<keyof typeof LIMITS, number>;
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const value = amount(body[key], LIMITS[key]);
    if (value === null) return { ok: false, error: `Valor inválido em ${key}.` };
    values[key] = value;
  }
  if (values.leaves + values.golden + values.xp + values.frozen === 0) {
    return { ok: false, error: 'O código precisa dar alguma recompensa.' };
  }

  let maxUses: number | null = null;
  if (body.max_uses != null && body.max_uses !== '') {
    maxUses = Number(body.max_uses);
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1_000_000) {
      return { ok: false, error: 'Limite de usos inválido.' };
    }
  }

  let expiresAt: string | null = null;
  if (body.expires_at != null && body.expires_at !== '') {
    const date = new Date(String(body.expires_at));
    if (Number.isNaN(date.getTime()) || date <= now) return { ok: false, error: 'Validade precisa ser uma data futura.' };
    expiresAt = date.toISOString();
  }

  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) || null : null;

  return { ok: true, value: { code, ...values, max_uses: maxUses, expires_at: expiresAt, note } };
}
