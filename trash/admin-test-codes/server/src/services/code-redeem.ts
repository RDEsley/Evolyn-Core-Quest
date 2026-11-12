import { randomUUID } from 'node:crypto';
import { normalizeRedeemCode } from '../data/code-registry.js';
import { User } from '../domain/User.js';
import { ADMIN_TEST_CODES, executeAdminTestCode } from './admin-test-codes.js';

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

export async function redeemCode(
  userId: string,
  rawCode: string,
  rawExecutionId?: unknown,
) {
  const code = normalizeRedeemCode(rawCode);
  if (!code) {
    throw Object.assign(new Error('Informe um código válido.'), { status: 400 });
  }

  if (!(ADMIN_TEST_CODES as readonly string[]).includes(code)) throw invalidForAccount();
  const actor = await User.findById(userId, { lean: true });
  if (!actor || (actor.role ?? 'user') !== 'admin') {
    throw invalidForAccount();
  }
  const executionId = parseExecutionId(rawExecutionId);
  return executeAdminTestCode(userId, code, executionId);
}
