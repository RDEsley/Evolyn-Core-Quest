import {
  findQuestDefinition,
  getQuestPeriodKey,
  isAssignmentCurrent,
  resolveAssignedQuests,
  selectQuestsForUser,
  type QuestContext,
  type QuestDefinition,
  type QuestScope,
} from '../../../shared/quests/catalog.js';
import { getSupabase } from '../db.js';
import { User, sanitizeUser } from '../domain/User.js';
import { rollDailyGiftReward, type DailyGiftRewardPayload } from './daily-gift.js';
import { MISSION_GIFT_REWARDS, missionGiftTier, type MissionGiftTier } from '../../../shared/economy/mission-gift.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';

export interface QuestStatus {
  id: string;
  scope: QuestScope;
  title: string;
  description: string;
  goal: number;
  xp: number;
  leaves: number;
  golden: number;
  progress: number;
  claimed: boolean;
  /** Liquidada agora, nesta leitura: a tela comemora uma vez. */
  just_rewarded: boolean;
  /** Missões diárias rendem um presente para coletar (null nas outras). */
  gift: MissionGiftTier | null;
  gift_claimed: boolean;
}

interface AssignmentRow {
  period_key: string;
  scope: string;
  quest_ids: string[];
  goal_overrides: Record<string, number> | null;
}

const DYNAMIC_GOALS = new Set(['weekly_plan_workouts', 'monthly_workouts_plan']);

async function saveAssignment(userId: string, periodKey: string, scope: QuestScope, quests: QuestDefinition[], replace: boolean) {
  const goal_overrides = Object.fromEntries(quests.filter((q) => DYNAMIC_GOALS.has(q.id)).map((q) => [q.id, q.goal]));
  const row = { user_id: userId, period_key: periodKey, scope, quest_ids: quests.map((q) => q.id), goal_overrides };
  const { error } = await getSupabase()
    .from('quest_assignments')
    .upsert(row, { onConflict: 'user_id,period_key', ignoreDuplicates: !replace });
  if (error) throw error;
  const { data, error: readError } = await getSupabase()
    .from('quest_assignments')
    .select('period_key, scope, quest_ids, goal_overrides')
    .eq('user_id', userId)
    .eq('period_key', periodKey)
    .maybeSingle();
  if (readError) throw readError;
  return (data as AssignmentRow | null) ?? { ...row };
}

/** Garante as missões do período. Atribuições do catálogo antigo são refeitas uma vez. */
export async function ensureQuestAssignments(userId: string, context: QuestContext, now = new Date()): Promise<QuestDefinition[]> {
  const scopes: QuestScope[] = ['daily', 'weekly', 'monthly'];
  const keys = scopes.map((scope) => getQuestPeriodKey(scope, now));
  const { data, error } = await getSupabase()
    .from('quest_assignments')
    .select('period_key, scope, quest_ids, goal_overrides')
    .eq('user_id', userId)
    .in('period_key', keys);
  if (error) throw error;
  const byKey = new Map(((data ?? []) as AssignmentRow[]).map((row) => [row.period_key, row]));
  const fresh = selectQuestsForUser(userId, context, now);

  const assigned: QuestDefinition[] = [];
  for (const scope of scopes) {
    const key = getQuestPeriodKey(scope, now);
    let row = byKey.get(key);
    if (!row || !isAssignmentCurrent(row.quest_ids ?? [])) {
      row = await saveAssignment(userId, key, scope, fresh.filter((q) => q.scope === scope), Boolean(row));
    }
    assigned.push(...resolveAssignedQuests(row.quest_ids ?? [], context, row.goal_overrides ?? {}));
  }
  return assigned;
}

async function rewardQuest(userId: string, quest: QuestDefinition, periodKey: string): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('claim_quest_reward_v2', {
    p_user_id: userId,
    p_quest_id: quest.id,
    p_period_key: periodKey,
    p_xp: quest.xp,
    p_leaves: quest.leaves,
    p_golden: quest.golden,
  });
  if (error) throw error;
  return (data as { status?: string })?.status === 'awarded';
}

/** Lista as missões e liquida na hora as que já foram concluídas (sem botão de coletar). */
export async function listQuestsForUser(userId: string, context: QuestContext): Promise<QuestStatus[]> {
  const now = new Date();
  const quests = await ensureQuestAssignments(userId, context, now);
  const keys = [...new Set(quests.map((q) => getQuestPeriodKey(q.scope, now)))];
  const { data: claims, error } = await getSupabase()
    .from('quest_claims')
    .select('quest_id, period_key, rewarded_at')
    .eq('user_id', userId)
    .in('period_key', keys);
  if (error) throw error;
  const rewarded = new Set(
    ((claims ?? []) as Array<{ quest_id: string; period_key: string; rewarded_at: string | null }>)
      .filter((row) => row.rewarded_at)
      .map((row) => `${row.quest_id}:${row.period_key}`),
  );

  const giftsOpened = await listOpenedMissionGifts(userId);
  const result: QuestStatus[] = [];
  for (const quest of quests) {
    const periodKey = getQuestPeriodKey(quest.scope, now);
    const progress = Math.min(quest.goal, quest.progress(context));
    let claimed = rewarded.has(`${quest.id}:${periodKey}`);
    let justRewarded = false;
    if (!claimed && progress >= quest.goal) {
      justRewarded = await rewardQuest(userId, quest, periodKey);
      claimed = true;
    }
    result.push({
      id: quest.id,
      scope: quest.scope,
      title: quest.title,
      description: quest.description,
      goal: quest.goal,
      xp: quest.xp,
      leaves: quest.leaves,
      golden: quest.golden,
      progress,
      claimed,
      just_rewarded: justRewarded,
      gift: missionGiftTier(quest.id, quest.scope),
      gift_claimed: giftsOpened.has(quest.id),
    });
  }
  return result;
}

/** Compatibilidade com clientes antigos: coletar uma missão concluída. */
export async function claimQuest(userId: string, questId: string, context: QuestContext) {
  const quests = await ensureQuestAssignments(userId, context);
  const quest = findQuestDefinition(questId, quests);
  if (!quest) throw Object.assign(new Error('Missão não encontrada.'), { status: 404 });
  if (quest.progress(context) < quest.goal) throw Object.assign(new Error('Missão ainda não concluída.'), { status: 409 });
  const awarded = await rewardQuest(userId, quest, getQuestPeriodKey(quest.scope));
  return { xp_ganho: awarded ? quest.xp : 0 };
}

// ——— Presentes das missões diárias ———

async function listOpenedMissionGifts(userId: string): Promise<Set<string>> {
  const { data, error } = await getSupabase()
    .from('mission_gift_claims')
    .select('quest_id')
    .eq('user_id', userId)
    .eq('day_key', getTodaySaoPaulo());
  // Sem a tabela (migration ainda não aplicada) as missões seguem funcionando, só sem presente aberto.
  if (error && (error.code === '42P01' || error.code === 'PGRST205')) return new Set();
  if (error) throw error;
  return new Set(((data ?? []) as Array<{ quest_id: string }>).map((row) => row.quest_id));
}

/** Sorteia as recompensas do presente sem repetir borda/pet dentro do mesmo presente. */
export function rollMissionGift(
  user: Parameters<typeof rollDailyGiftReward>[0],
  tier: MissionGiftTier,
): DailyGiftRewardPayload[] {
  const reserved = new Set<string>();
  const rewards: DailyGiftRewardPayload[] = [];
  for (let i = 0; i < MISSION_GIFT_REWARDS[tier]; i += 1) {
    const reward = rollDailyGiftReward(user, { excludedCosmeticIds: reserved });
    if (reward.cosmetic_id) reserved.add(reward.cosmetic_id);
    rewards.push(reward);
  }
  return rewards;
}

/** Coleta o presente de uma missão diária concluída hoje. Idempotente: repetir devolve o mesmo presente. */
export async function claimMissionGift(userId: string, questId: string, context: QuestContext) {
  const quests = await ensureQuestAssignments(userId, context);
  const quest = findQuestDefinition(questId, quests);
  const tier = quest ? missionGiftTier(quest.id, quest.scope) : null;
  if (!quest || !tier) throw Object.assign(new Error('Missão não encontrada.'), { status: 404 });
  if (quest.progress(context) < quest.goal) throw Object.assign(new Error('Missão ainda não concluída.'), { status: 409 });
  const user = await User.findById(userId, { lean: true });
  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });

  const rewards = rollMissionGift(user, tier);
  const leaves = rewards.reduce((sum, reward) => sum + Math.max(0, reward.leaves ?? 0), 0);
  const cosmeticIds = rewards.map((reward) => reward.cosmetic_id).filter((id): id is string => Boolean(id));
  const { data, error } = await getSupabase().rpc('claim_mission_gift_atomic', {
    p_user_id: userId,
    p_quest_id: quest.id,
    p_tier: tier,
    p_rewards: rewards,
    p_leaves: leaves,
    p_cosmetic_ids: cosmeticIds,
  });
  if (error) throw error;
  const result = data as { status: 'claimed' | 'already_claimed'; rewards: DailyGiftRewardPayload[] };
  const refreshed = await User.findById(userId);
  if (!refreshed) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  return { status: result.status, tier, rewards: result.rewards ?? rewards, user: sanitizeUser(refreshed) };
}
