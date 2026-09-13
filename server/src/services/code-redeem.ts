import { randomUUID } from 'node:crypto';
import {
  findPublicCodeDefinition,
  isPublicCodeActive,
  normalizeRedeemCode,
  resolveCodeAccess,
} from '../data/code-registry.js';
import { User } from '../domain/User.js';
import { executeAdminTestCode } from './admin-test-codes.js';
import { getTodaySaoPaulo } from '../utils/timezone.js';

export const REDEEM_INVALID_FOR_ACCOUNT =
  'Código inválido ou indisponível para esta conta.';

const EXECUTION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function invalidForAccount() {
  return Object.assign(new Error(REDEEM_INVALID_FOR_ACCOUNT), { status: 404 });
}

function parseExecutionId(raw: unknown): string {
  const value = typeof raw === 'string' && raw.trim() ? raw.trim() : randomUUID();
  if (!EXECUTION_ID_PATTERN.test(value)) {
    throw Object.assign(new Error('execution_id inválido.'), { status: 400 });
  }
  return value;
}

async function redeemPublicCode(_userId: string, code: string) {
  const definition = findPublicCodeDefinition(code);
  if (!definition || !isPublicCodeActive(definition, getTodaySaoPaulo())) {
    throw invalidForAccount();
  }
  // Future: atomic redemption via service_role RPC using definition.rewards.
  throw Object.assign(new Error('Resgate público ainda não disponível para este código.'), {
    status: 501,
  });
}

export async function redeemCode(
  userId: string,
  rawCode: string,
  rawExecutionId?: unknown,
) {
  const code = normalizeRedeemCode(rawCode);
  if (!code) {
    throw Object.assign(new Error('Informe um código válido.'), { status: 400 });
  }

  const access = resolveCodeAccess(code);
  if (!access) throw invalidForAccount();

  if (access === 'admin_only') {
    const actor = await User.findById(userId, { lean: true });
    if (!actor || (actor.role ?? 'user') !== 'admin') {
      throw invalidForAccount();
    }
    const executionId = parseExecutionId(rawExecutionId);
    return executeAdminTestCode(userId, code, executionId);
  }

  return redeemPublicCode(userId, code);
}
