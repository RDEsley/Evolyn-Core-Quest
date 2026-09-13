import { ADMIN_TEST_CODES } from '../services/admin-test-codes.js';

export type CodeAccess = 'public' | 'admin_only';

export interface PublicCodeRewards {
  leaves?: number;
  golden_leaves?: number;
  gems?: number;
}

/** Promo codes redeemable by any authenticated user when active. */
export interface PublicCodeDefinition {
  code: string;
  access: 'public';
  enabled: boolean;
  /** Inclusive start date (YYYY-MM-DD, America/Sao_Paulo). */
  activeFrom?: string;
  /** Inclusive end date (YYYY-MM-DD, America/Sao_Paulo). */
  activeUntil?: string;
  rewards: PublicCodeRewards;
  oncePerUser?: boolean;
}

/**
 * Registry for public promo codes. Policy is server-side only — never expose
 * admin-only QA codes or disabled legacy entries in the client.
 */
export const PUBLIC_CODE_REGISTRY: readonly PublicCodeDefinition[] = [
  {
    code: 'abdoria',
    access: 'public',
    enabled: false,
    rewards: { leaves: 999 },
    oncePerUser: true,
  },
  {
    code: 'discord',
    access: 'public',
    enabled: false,
    rewards: { leaves: 1000 },
    oncePerUser: true,
  },
  {
    code: 'hexa2026',
    access: 'public',
    enabled: false,
    rewards: { gems: 1 },
    oncePerUser: true,
  },
];

export function normalizeRedeemCode(raw: string): string | null {
  const code = raw.trim().toLowerCase();
  if (!/^[a-z0-9]{3,32}$/.test(code)) return null;
  return code;
}

export function resolveCodeAccess(code: string): CodeAccess | null {
  if ((ADMIN_TEST_CODES as readonly string[]).includes(code)) return 'admin_only';
  if (PUBLIC_CODE_REGISTRY.some((entry) => entry.code === code)) return 'public';
  return null;
}

export function findPublicCodeDefinition(code: string): PublicCodeDefinition | null {
  return PUBLIC_CODE_REGISTRY.find((entry) => entry.code === code) ?? null;
}

export function isPublicCodeActive(
  definition: PublicCodeDefinition,
  todaySaoPaulo: string,
): boolean {
  if (!definition.enabled) return false;
  if (definition.activeFrom && todaySaoPaulo < definition.activeFrom) return false;
  if (definition.activeUntil && todaySaoPaulo > definition.activeUntil) return false;
  return true;
}
