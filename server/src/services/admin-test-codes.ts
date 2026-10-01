import { getSupabase } from '../db.js';
import { User, sanitizeUser } from '../domain/User.js';
import { buildQuestContext } from './day.js';
import { ensureQuestAssignments } from './quests.js';
import { getTodaySaoPaulo } from '../utils/timezone.js';
import {
  MAX_ACCOUNT_LEVEL,
  xpFloorForLevel,
  xpLevelFromTotal,
} from '../../../shared/types/xp-level.js';

export const ADMIN_TEST_CODES = [
  'levelup',
  'streak',
  'frozen',
  'reset',
  'evolucao',
  'meta',
  'missao',
  'folhas',
  'dourada',
] as const;

export type AdminTestCode = (typeof ADMIN_TEST_CODES)[number];

interface RpcResult {
  code: AdminTestCode;
  execution_id: string;
  replayed: boolean;
  xp_before?: number;
  xp_after?: number;
  streak_before?: number;
  streak_after?: number;
  preserved_streak?: number;
  frozen_days?: string[];
  wallet_currency?: 'leaves' | 'golden_leaves';
  wallet_delta?: number;
  wallet_balance?: number;
  activity_points_today?: number;
  activity_points_target?: number;
  activity_xp_today?: number;
  activity_xp_cap?: number;
  daily_gift_ready?: boolean;
  mission_preview_id?: string | null;
  evolution_preview?: boolean;
  day_reset?: string;
}

function isAdminTestCode(value: string): value is AdminTestCode {
  return (ADMIN_TEST_CODES as readonly string[]).includes(value);
}

async function payloadFor(code: AdminTestCode, userId: string) {
  if (code === 'levelup') {
    const user = await User.findById(userId, { lean: true });
    if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
    const currentXp = Math.max(0, user.gamificacao.nivel_xp);
    const currentLevel = xpLevelFromTotal(currentXp);
    return {
      expected_xp: currentXp,
      target_xp:
        currentLevel >= MAX_ACCOUNT_LEVEL ? currentXp : xpFloorForLevel(currentLevel + 1),
    };
  }
  if (code === 'missao') {
    const context = await buildQuestContext(userId);
    const assigned = await ensureQuestAssignments(userId, context);
    return { mission_id: assigned.find((quest) => quest.scope === 'daily')?.id ?? null };
  }
  return {};
}

export async function executeAdminTestCode(
  userId: string,
  rawCode: string,
  executionId: string,
) {
  const code = rawCode.trim().toLowerCase();
  if (!isAdminTestCode(code)) {
    throw Object.assign(new Error('Código de teste inválido.'), { status: 404 });
  }

  let result: RpcResult | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const payload = await payloadFor(code, userId);
    const rpc = code === 'meta'
      ? getSupabase().rpc('execute_admin_activity_meta_test_code', {
          p_user_id: userId,
          p_execution_id: executionId,
          p_today: getTodaySaoPaulo(),
        })
      : code === 'reset'
        ? getSupabase().rpc('execute_admin_reset_test_code', {
            p_user_id: userId,
            p_execution_id: executionId,
            p_today: getTodaySaoPaulo(),
          })
      : getSupabase().rpc('execute_admin_test_code', {
          p_user_id: userId,
          p_execution_id: executionId,
          p_code: code,
          p_today: getTodaySaoPaulo(),
          p_payload: payload,
        });
    const { data, error } = await rpc;
    if (!error) {
      result = data as RpcResult;
      break;
    }
    if (error.message?.includes('admin_test_state_changed') && attempt === 0) continue;
    if (error.message?.includes('admin_only')) {
      throw Object.assign(new Error('Apenas administradores.'), { status: 403 });
    }
    throw error;
  }
  if (!result) throw new Error('Não foi possível executar a ferramenta de teste.');

  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  const levelBefore = xpLevelFromTotal(result.xp_before ?? user.gamificacao.nivel_xp);
  const levelAfter = xpLevelFromTotal(result.xp_after ?? user.gamificacao.nivel_xp);

  return {
    ...result,
    user: sanitizeUser(user),
    level_up:
      code === 'levelup' && levelAfter > levelBefore
        ? { level_anterior: levelBefore, level_novo: levelAfter }
        : null,
    streak_celebration:
      code === 'streak' && result.streak_after! > result.streak_before!
        ? { streak_anterior: result.streak_before!, streak_atual: result.streak_after! }
        : null,
    frozen_celebration:
      code === 'frozen'
        ? {
            preserved_streak: result.preserved_streak ?? user.gamificacao.streak_atual,
            frozen_days: result.frozen_days ?? [getTodaySaoPaulo()],
          }
        : null,
    wallet_event:
      result.wallet_currency && result.wallet_delta && result.wallet_balance != null
        ? {
            currency: result.wallet_currency,
            delta: result.wallet_delta,
            balanceAfter: result.wallet_balance,
            source: 'admin_test' as const,
          }
        : null,
  };
}
