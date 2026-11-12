/**
 * Missões 1.0 — rotina, treino e alimentação. Seleção determinística por usuário/período
 * (America/Sao_Paulo); progresso é puro sobre QuestContext; o servidor liquida
 * automaticamente as concluídas (sem botão de coletar).
 */

import { getTodaySaoPaulo, getWeekStartSaoPaulo } from '../utils/timezone.js';

export type QuestScope = 'daily' | 'weekly' | 'monthly';
export type QuestDomain = 'routine' | 'training' | 'nutrition' | 'general';

export interface QuestReward {
  xp: number;
  leaves: number;
  golden: number;
}

/** Recompensa por período. Mudar aqui vale para todas as missões do período. */
export const QUEST_REWARDS: Record<QuestScope, QuestReward> = {
  daily: { xp: 15, leaves: 0, golden: 0 },
  weekly: { xp: 50, leaves: 100, golden: 0 },
  monthly: { xp: 150, leaves: 300, golden: 1 },
};

export const QUEST_DAILY_COUNT = 3;
export const QUEST_WEEKLY_COUNT = 3;
export const QUEST_MONTHLY_COUNT = 3;

export interface QuestContext {
  /** Tarefas da rotina programadas para hoje. */
  routineTasksToday: number;
  routineDoneToday: number;
  routineOnTimeToday: number;
  routineDoneThisWeek: number;
  routineDoneThisMonth: number;
  /** Dias distintos com ao menos um bloco concluído na semana. */
  routineDaysThisWeek: number;
  /** Dias do mês com todas as tarefas feitas (mínimo de 3). */
  perfectDaysThisMonth: number;
  hasRoutineTasks: boolean;
  trainedToday: boolean;
  trainingDayToday: boolean;
  weeklyTrainingDays: number;
  workoutsThisWeek: number;
  workoutsThisMonth: number;
  activeToday: boolean;
  activeDaysThisWeek: number;
  activeDaysThisMonth: number;
  /** Meta semanal de dias ativos da sequência. */
  weeklyGoal: number;
  daysRemainingInMonth: number;
  dayOfMonth: number;
  nutritionSetup: boolean;
  mealsLoggedToday: number;
  nutritionDaysThisWeek: number;
  nutritionDaysThisMonth: number;
}

export interface QuestDefinition {
  id: string;
  scope: QuestScope;
  domain: QuestDomain;
  title: string;
  description: string;
  goal: number;
  xp: number;
  leaves: number;
  golden: number;
  progress: (ctx: QuestContext) => number;
  eligible?: (ctx: QuestContext) => boolean;
}

type Template = Omit<QuestDefinition, 'xp' | 'leaves' | 'golden'>;

function withReward(template: Template): QuestDefinition {
  return { ...template, ...QUEST_REWARDS[template.scope] };
}

const TEMPLATES: Template[] = [
  // ——— Diárias ———
  { id: 'daily_routine_3', scope: 'daily', domain: 'routine', title: 'Três de uma vez', description: 'Conclua 3 blocos da rotina hoje', goal: 3,
    eligible: (c) => c.routineTasksToday >= 3, progress: (c) => Math.min(c.routineDoneToday, 3) },
  { id: 'daily_routine_on_time', scope: 'daily', domain: 'routine', title: 'Na hora certa', description: 'Conclua um bloco no horário', goal: 1,
    eligible: (c) => c.routineTasksToday >= 1, progress: (c) => Math.min(c.routineOnTimeToday, 1) },
  { id: 'daily_routine_all', scope: 'daily', domain: 'routine', title: 'Dia fechado', description: 'Conclua todas as tarefas da rotina de hoje', goal: 1,
    eligible: (c) => c.routineTasksToday >= 2, progress: (c) => (c.routineTasksToday > 0 && c.routineDoneToday >= c.routineTasksToday ? 1 : 0) },
  { id: 'daily_train', scope: 'daily', domain: 'training', title: 'Treino do dia', description: 'Faça o treino de hoje', goal: 1,
    eligible: (c) => c.trainingDayToday, progress: (c) => (c.trainedToday ? 1 : 0) },
  { id: 'daily_nutrition_meal', scope: 'daily', domain: 'nutrition', title: 'Refeição registrada', description: 'Registre uma refeição hoje', goal: 1,
    eligible: (c) => c.nutritionSetup, progress: (c) => Math.min(c.mealsLoggedToday, 1) },
  { id: 'daily_any_action', scope: 'daily', domain: 'general', title: 'Dia ativo', description: 'Faça qualquer ação válida hoje', goal: 1,
    progress: (c) => (c.activeToday ? 1 : 0) },

  // ——— Semanais ———
  { id: 'weekly_routine_15', scope: 'weekly', domain: 'routine', title: 'Semana em blocos', description: 'Conclua 15 blocos da rotina nesta semana', goal: 15,
    eligible: (c) => c.hasRoutineTasks, progress: (c) => Math.min(c.routineDoneThisWeek, 15) },
  { id: 'weekly_routine_days_4', scope: 'weekly', domain: 'routine', title: 'Quatro dias de rotina', description: 'Conclua blocos em 4 dias desta semana', goal: 4,
    eligible: (c) => c.hasRoutineTasks, progress: (c) => Math.min(c.routineDaysThisWeek, 4) },
  { id: 'weekly_secured', scope: 'weekly', domain: 'general', title: 'Semana garantida', description: 'Cumpra a meta de dias ativos da semana', goal: 1,
    progress: (c) => (c.activeDaysThisWeek >= c.weeklyGoal ? 1 : 0) },
  { id: 'weekly_plan_workouts', scope: 'weekly', domain: 'training', title: 'Plano da semana', description: 'Cumpra os treinos do seu plano nesta semana', goal: 1,
    eligible: (c) => c.weeklyTrainingDays >= 1, progress: (c) => Math.min(c.workoutsThisWeek, Math.max(1, c.weeklyTrainingDays)) },
  { id: 'weekly_nutrition_3_days', scope: 'weekly', domain: 'nutrition', title: 'Alimentação da semana', description: 'Registre refeições em 3 dias desta semana', goal: 3,
    eligible: (c) => c.nutritionSetup, progress: (c) => Math.min(c.nutritionDaysThisWeek, 3) },

  // ——— Mensais ———
  { id: 'monthly_routine_60', scope: 'monthly', domain: 'routine', title: 'Mês organizado', description: 'Conclua 60 blocos da rotina neste mês', goal: 60,
    eligible: (c) => c.hasRoutineTasks, progress: (c) => Math.min(c.routineDoneThisMonth, 60) },
  { id: 'monthly_perfect_days_5', scope: 'monthly', domain: 'routine', title: 'Cinco dias perfeitos', description: 'Feche 5 dias com todas as tarefas feitas', goal: 5,
    eligible: (c) => c.hasRoutineTasks && c.daysRemainingInMonth + c.perfectDaysThisMonth >= 5, progress: (c) => Math.min(c.perfectDaysThisMonth, 5) },
  { id: 'monthly_active_15', scope: 'monthly', domain: 'general', title: 'Presença no mês', description: 'Tenha 15 dias ativos neste mês', goal: 15,
    eligible: (c) => c.daysRemainingInMonth + c.activeDaysThisMonth >= 15, progress: (c) => Math.min(c.activeDaysThisMonth, 15) },
  { id: 'monthly_workouts_plan', scope: 'monthly', domain: 'training', title: 'Constância no treino', description: 'Complete os treinos do mês conforme seu plano', goal: 1,
    eligible: (c) => c.weeklyTrainingDays >= 1, progress: (c) => c.workoutsThisMonth },
  { id: 'monthly_nutrition_10_days', scope: 'monthly', domain: 'nutrition', title: 'Mês na alimentação', description: 'Registre refeições em 10 dias neste mês', goal: 10,
    eligible: (c) => c.nutritionSetup && c.daysRemainingInMonth + c.nutritionDaysThisMonth >= 10, progress: (c) => Math.min(c.nutritionDaysThisMonth, 10) },
];

export const QUEST_TEMPLATE_POOL: readonly QuestDefinition[] = TEMPLATES.map(withReward);

const FALLBACK: Record<QuestScope, QuestDefinition> = {
  daily: QUEST_TEMPLATE_POOL.find((q) => q.id === 'daily_any_action')!,
  weekly: QUEST_TEMPLATE_POOL.find((q) => q.id === 'weekly_secured')!,
  monthly: withReward({ id: 'monthly_active_soft', scope: 'monthly', domain: 'general', title: 'Presença possível', description: 'Tenha 8 dias ativos neste mês', goal: 8, progress: (c) => Math.min(c.activeDaysThisMonth, 8) }),
};

/** Metas que dependem do contexto no momento em que o período começa. */
export function materializeQuest(template: QuestDefinition, ctx: QuestContext, goalOverride?: number): QuestDefinition {
  if (template.id === 'weekly_plan_workouts') {
    const goal = goalOverride ?? Math.max(1, ctx.weeklyTrainingDays);
    return { ...template, goal, description: `Treine ${goal} ${goal === 1 ? 'vez' : 'vezes'} nesta semana`, progress: (c) => Math.min(c.workoutsThisWeek, goal) };
  }
  if (template.id === 'monthly_workouts_plan') {
    const weeks = Math.max(1, Math.ceil((ctx.dayOfMonth + ctx.daysRemainingInMonth) / 7));
    const goal = goalOverride ?? Math.min(16, Math.max(4, ctx.weeklyTrainingDays * Math.min(4, weeks)));
    return { ...template, goal, description: `Complete ${goal} treinos neste mês`, progress: (c) => Math.min(c.workoutsThisMonth, goal) };
  }
  return template;
}

function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Ordem estável por usuário/período, preferindo domínios variados. */
function stablePick(items: readonly QuestDefinition[], seed: string, count: number): QuestDefinition[] {
  const ranked = [...items].sort((a, b) => fnv1a(`${seed}:${a.id}`) - fnv1a(`${seed}:${b.id}`) || a.id.localeCompare(b.id));
  const picked: QuestDefinition[] = [];
  const domains = new Set<QuestDomain>();
  for (const item of ranked) {
    if (picked.length >= count) break;
    if (domains.has(item.domain)) continue;
    picked.push(item);
    domains.add(item.domain);
  }
  for (const item of ranked) {
    if (picked.length >= count) break;
    if (!picked.includes(item)) picked.push(item);
  }
  return picked;
}

export function selectQuestsForUser(userId: string, ctx: QuestContext, now = new Date()): QuestDefinition[] {
  const scopes: Array<[QuestScope, number]> = [['daily', QUEST_DAILY_COUNT], ['weekly', QUEST_WEEKLY_COUNT], ['monthly', QUEST_MONTHLY_COUNT]];
  return scopes.flatMap(([scope, count]) => {
    const eligible = QUEST_TEMPLATE_POOL.filter((q) => q.scope === scope && (q.eligible?.(ctx) ?? true));
    const picked = stablePick(eligible, `${userId}:${getQuestPeriodKey(scope, now)}`, count);
    if (picked.length === 0) picked.push(FALLBACK[scope]);
    return picked.map((q) => materializeQuest(q, ctx));
  });
}

/** Resolve as missões já atribuídas no período (ids persistidos em quest_assignments). */
export function resolveAssignedQuests(
  questIds: readonly string[],
  ctx: QuestContext,
  goalOverrides: Record<string, number> = {},
): QuestDefinition[] {
  const byId = new Map<string, QuestDefinition>([...QUEST_TEMPLATE_POOL, FALLBACK.monthly].map((q) => [q.id, q]));
  return questIds
    .map((id) => byId.get(id))
    .filter((q): q is QuestDefinition => Boolean(q))
    .map((q) => materializeQuest(q, ctx, goalOverrides[q.id]));
}

export function findQuestDefinition(questId: string, assigned: readonly QuestDefinition[]): QuestDefinition | undefined {
  return assigned.find((q) => q.id === questId);
}

/** Chave estável do período em America/Sao_Paulo. */
export function getQuestPeriodKey(scope: QuestScope, now = new Date()): string {
  if (scope === 'daily') return getTodaySaoPaulo(now);
  if (scope === 'weekly') return `W${getWeekStartSaoPaulo(now)}`;
  return `M${getTodaySaoPaulo(now).slice(0, 7)}`;
}

export function getQuestPeriodKeyAliases(scope: QuestScope, now = new Date()): string[] {
  return [getQuestPeriodKey(scope, now)];
}

/** Assignment do catálogo antigo (ids desconhecidos) precisa ser refeito no período. */
export function isAssignmentCurrent(questIds: readonly string[]): boolean {
  const known = new Set([...QUEST_TEMPLATE_POOL.map((q) => q.id), FALLBACK.monthly.id]);
  return questIds.length > 0 && questIds.every((id) => known.has(id));
}
