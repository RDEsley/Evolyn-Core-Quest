import { DEFAULT_ROUTINE_REMINDER, type RoutineBlock } from '@shared/routine';
import { MEAL_TYPE_LABELS, type MealType, type NutritionMealReminder } from '@shared/nutrition';
import { archiveRoutineBlock, getRoutineState, loadRoutine, saveRoutineBlock } from './routine-store';

export interface PlanSyncResult {
  created: number;
  updated: number;
  removed: number;
}

/** Títulos que a pessoa costuma dar ao mesmo compromisso; evitam duplicar um bloco que ela já criou. */
const MEAL_ALIASES: Record<string, string[]> = {
  breakfast: ['cafe da manha', 'cafe', 'desjejum'],
  lunch: ['almoco'],
  snack: ['lanche', 'lanche da tarde', 'lanche da manha'],
  dinner: ['jantar', 'janta'],
  supper: ['ceia'],
};
const TRAINING_ALIASES = ['treino', 'treinar', 'academia', 'musculacao', 'exercicio', 'exercicios'];

const MEAL_LOOK: Record<string, { icon: string; duration: number }> = {
  breakfast: { icon: 'coffee', duration: 20 },
  lunch: { icon: 'utensils', duration: 45 },
  snack: { icon: 'apple', duration: 15 },
  dinner: { icon: 'utensils', duration: 45 },
  supper: { icon: 'moon', duration: 15 },
};

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function currentBlocks(userId: string): Promise<RoutineBlock[]> {
  const state = getRoutineState();
  if (!state.loaded || state.userId !== userId) await loadRoutine(userId);
  return getRoutineState().blocks;
}

interface Wanted {
  ref: string;
  aliases: string[];
  block: Omit<RoutineBlock, 'id' | 'plan_ref' | 'sort_order'>;
}

/**
 * Cria ou atualiza os blocos de um plano na Rotina, sem duplicar:
 * 1) bloco já ligado ao plano (mesmo `plan_ref`) é atualizado;
 * 2) bloco que a pessoa já criou com o mesmo nome (ex.: "Almoço") é adotado e passa a seguir o plano;
 * 3) só então um bloco novo é criado.
 */
async function syncWanted(userId: string, scope: string, wanted: Wanted[]): Promise<PlanSyncResult> {
  const blocks = await currentBlocks(userId);
  const result: PlanSyncResult = { created: 0, updated: 0, removed: 0 };
  const claimed = new Set<string>();
  const baseOrder = Date.now() % 1_000_000;

  for (const [index, item] of wanted.entries()) {
    const linked = blocks.find((block) => block.plan_ref === item.ref && !claimed.has(block.id));
    const adoptable = linked
      ? null
      : blocks.find(
          (block) =>
            !block.plan_ref &&
            !claimed.has(block.id) &&
            block.kind === 'task' &&
            item.aliases.includes(normalize(block.title)),
        );
    const existing = linked ?? adoptable;
    if (existing) {
      claimed.add(existing.id);
      await saveRoutineBlock({
        ...existing,
        start_time: item.block.start_time,
        weekdays: item.block.weekdays,
        once_date: null,
        plan_ref: item.ref,
        reminder: { ...existing.reminder, enabled: item.block.reminder.enabled },
        // Se já era um bloco do plano, mantém a duração que a pessoa ajustou; adotado: usa a do plano.
        duration_min: linked ? existing.duration_min : item.block.duration_min,
      });
      result.updated += 1;
    } else {
      await saveRoutineBlock({
        ...item.block,
        id: crypto.randomUUID(),
        plan_ref: item.ref,
        sort_order: baseOrder + index,
      });
      result.created += 1;
    }
  }

  // Refeições desligadas no plano saem da Rotina (só os blocos que o plano criou ou adotou).
  const keep = new Set(wanted.map((item) => item.ref));
  for (const block of blocks) {
    if (block.plan_ref?.startsWith(scope) && !keep.has(block.plan_ref)) {
      await archiveRoutineBlock(block.id);
      result.removed += 1;
    }
  }
  return result;
}

export function syncNutritionToRoutine(userId: string, meals: readonly NutritionMealReminder[]): Promise<PlanSyncResult> {
  const wanted: Wanted[] = meals
    .filter((meal) => meal.enabled && meal.meal_type !== 'custom' && meal.meal_type !== 'other')
    .map((meal) => {
      const type = meal.meal_type as MealType;
      const look = MEAL_LOOK[type] ?? { icon: 'utensils', duration: 30 };
      const label = MEAL_TYPE_LABELS[type];
      return {
        ref: `nutrition:${type}`,
        aliases: [...(MEAL_ALIASES[type] ?? []), normalize(label)],
        block: {
          title: label,
          icon: look.icon,
          tone: 'alimentacao' as const,
          kind: 'task' as const,
          start_time: meal.time,
          duration_min: look.duration,
          weekdays: meal.weekdays.length ? meal.weekdays : [0, 1, 2, 3, 4, 5, 6],
          once_date: null,
          reminder: { ...DEFAULT_ROUTINE_REMINDER },
          steps: [],
        },
      };
    });
  return syncWanted(userId, 'nutrition', wanted);
}

export function syncTrainingToRoutine(
  userId: string,
  plan: { days: number[]; time: string; reminder: boolean; minutes: number },
): Promise<PlanSyncResult> {
  const wanted: Wanted[] = plan.days.length
    ? [
        {
          ref: 'training',
          aliases: TRAINING_ALIASES,
          block: {
            title: 'Treino',
            icon: 'dumbbell',
            tone: 'treino',
            kind: 'task',
            start_time: plan.time,
            duration_min: Math.min(180, Math.max(10, Math.round(plan.minutes / 5) * 5)),
            weekdays: [...plan.days].sort(),
            once_date: null,
            reminder: { ...DEFAULT_ROUTINE_REMINDER, enabled: plan.reminder },
            steps: [],
          },
        },
      ]
    : [];
  return syncWanted(userId, 'training', wanted);
}

export function describeSync(result: PlanSyncResult): string {
  const parts: string[] = [];
  if (result.created) parts.push(`${result.created} ${result.created === 1 ? 'bloco criado' : 'blocos criados'}`);
  if (result.updated) parts.push(`${result.updated} ${result.updated === 1 ? 'atualizado' : 'atualizados'}`);
  if (result.removed) parts.push(`${result.removed} ${result.removed === 1 ? 'removido' : 'removidos'}`);
  return parts.length ? `Rotina: ${parts.join(', ')}.` : 'Rotina já estava em dia.';
}

/** Há blocos de um plano (`nutrition` / `training`) na Rotina? */
export function hasPlanBlocks(blocks: readonly RoutineBlock[], scope: 'nutrition' | 'training'): boolean {
  return blocks.some((block) => !block.archived_at && block.plan_ref?.startsWith(scope));
}
