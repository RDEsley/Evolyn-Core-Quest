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
