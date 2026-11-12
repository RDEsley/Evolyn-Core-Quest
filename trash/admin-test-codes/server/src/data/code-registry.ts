/** Normaliza somente comandos internos de QA; não existe catálogo público. */
export function normalizeRedeemCode(raw: string): string | null {
  const code = raw.trim().toLowerCase();
  if (!/^[a-z0-9]{3,32}$/.test(code)) return null;
  return code;
}
