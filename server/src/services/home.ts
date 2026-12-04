import { User } from '../domain/User.js';
import { ActiveDays } from '../repositories/active-days-repository.js';
import { buildQuestContext } from './day.js';
import { listQuestsForUser } from './quests.js';
import { getDailyGoals, getHarvestStatus } from './rewards.js';
import { computeWeeklyStreak, normalizeWeeklyGoal } from '../../../shared/streak/weekly.js';
import { addDays, weekStartOf } from '../../../shared/routine/index.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';

/** Painel do Início: semana, colheita, metas do dia e missões em uma chamada. */
export async function getHomeSnapshot(userId: string) {
  const today = getTodaySaoPaulo();
  const user = await User.findById(userId, { lean: true });
  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  const weekStart = weekStartOf(today);
  // Cada parte do painel é independente: uma falha não esconde as outras.
  const [activeDays, harvest, goals, quests] = await Promise.all([
    ActiveDays.listSince(userId, addDays(weekStart, -7 * 12)),
    getHarvestStatus(userId).catch((error) => {
      console.error('home: harvest error:', error);
      return { ready: false, pending_days: 0 };
    }),
    getDailyGoals(userId).catch((error) => {
      console.error('home: goals error:', error);
      return { day_key: today, goals: [] };
    }),
    buildQuestContext(userId)
      .then((ctx) => listQuestsForUser(userId, ctx))
      .catch((error) => {
        console.error('home: quests error:', error);
        return [];
      }),
  ]);
  const goal = normalizeWeeklyGoal(user.preferencias?.meta_semanal_dias);
  const keys = activeDays.map((day) => day.day_key);
  const streak = computeWeeklyStreak(keys, today, goal, user.gamificacao.semanas_protegidas ?? []);
  // Último dia com atividade (o pet fica triste/cansado com dias parados). Sem nenhum na
  // janela, conta desde a criação da conta.
  const lastActive = keys.at(-1) ?? (user.createdAt ? getTodaySaoPaulo(new Date(user.createdAt)) : null);
  return {
    day_key: today,
    last_active: lastActive,
    week: {
      start: weekStart,
      days: Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
      active: keys.filter((key) => key >= weekStart),
      goal,
      secured: streak.thisWeek.secured,
      streak: streak.current,
      best: Math.max(streak.best, Number(user.gamificacao.semanas_maior ?? 0)),
    },
    harvest,
    goals: goals.goals,
    quests,
  };
}
