import { getSupabase } from '../db.js';
import { User, sanitizeUser } from '../domain/User.js';
import {
  DEFAULT_COSMETICOS,
  DEFAULT_PREFERENCIAS,
  DEFAULT_USER_DADOS_SALVOS,
  DEFAULT_XP_DIARIO,
  FROZEN_STREAK_ITEM_ID,
} from '../types/index.js';
import { syncShopUnlocks } from './shop.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';

/**
 * Ferramentas de teste do painel flutuante de administração. Agem só na conta de quem
 * administra (nunca em outra conta) e servem para refazer fluxos do zero no app real.
 */

/** Recompensas e marcações do dia que voltam a ficar disponíveis ao "reiniciar o dia". */
const DAY_TABLES = ['daily_harvest_claims', 'daily_goal_claims', 'nutrition_daily_meal_claims', 'daily_reward_claims'] as const;

/** Dados de jogo da conta apagados ao "zerar a conta". Amizades, avisos push, suporte e denúncias ficam. */
const ACCOUNT_TABLES_BY_USER_ID = [
  'active_days',
  'daily_goal_claims',
  'daily_harvest_claims',
  'daily_reward_claims',
  'daily_workout_rewards',
  'food_favorites',
  'food_logs',
  'nutrition_daily_meal_claims',
  'nutrition_daily_meal_states',
  'nutrition_log_batch_idempotency',
  'nutrition_profiles',
  'nutrition_recipe_favorites',
  'notifications',
  'quest_assignments',
  'quest_claims',
  'routine_block_logs',
  'routine_day_bonuses',
  'routine_blocks',
  'routine_imports',
  'weight_logs',
] as const;
const ACCOUNT_TABLES_BY_USUARIO_ID = ['workout_history', 'workout_completion_feedback'] as const;

async function wipe(table: string, column: string, userId: string, extra?: { column: string; value: string }) {
  let query = getSupabase().from(table).delete().eq(column, userId);
  if (extra) query = query.eq(extra.column, extra.value);
  const { error } = await query;
  // Tabela ausente em algum ambiente não impede o resto do reset.
  if (error && error.code !== '42P01' && error.code !== 'PGRST205') throw error;
}

export async function resetTestDay(userId: string) {
  const today = getTodaySaoPaulo();
  for (const table of DAY_TABLES) await wipe(table, 'user_id', userId, { column: 'day_key', value: today });
  await wipe('routine_block_logs', 'user_id', userId, { column: 'day_key', value: today });
  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  user.xp_diario = { ...DEFAULT_XP_DIARIO, data_reset: today };
  await user.save();
  return { day_key: today, user: sanitizeUser(user) };
}

export async function resetTestAccount(userId: string) {
  for (const table of ACCOUNT_TABLES_BY_USER_ID) await wipe(table, 'user_id', userId);
  for (const table of ACCOUNT_TABLES_BY_USUARIO_ID) await wipe(table, 'usuario_id', userId);

  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  user.gamificacao = { nivel_xp: 0, streak_atual: 0, streak_maior: 0, total_minutos: 0, conquistas: [] };
  user.cosmeticos = { ...DEFAULT_COSMETICOS, desbloqueados: [], moedas: 0, moedas_total_ganhas: 0, moedas_xp_blocos: 0 };
  user.gems = 0;
  user.inventario = { itens: [{ item_id: FROZEN_STREAK_ITEM_ID, quantidade: 3 }] };
  user.xp_diario = { ...DEFAULT_XP_DIARIO, data_reset: getTodaySaoPaulo() };
  user.preferencias = { ...DEFAULT_PREFERENCIAS };
  user.dados_salvos = DEFAULT_USER_DADOS_SALVOS;
  user.ab_training_profile_v2 = null;
  user.onboarding_completed = false;
  // Admin continua admin: a borda de admin e a Especial voltam na sincronização.
  syncShopUnlocks(user);
  await user.save();
  return { user: sanitizeUser(user) };
}
