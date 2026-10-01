import type { UserRecord } from '../domain/User.js';
import type { XpBreakdown } from '../types/index.js';
import {
  MOEDA_XP_STEP,
  DEFAULT_COSMETICOS,
  XP_ACHIEVEMENT_BONUS,
  XP_DAILY_MIN_EXERCISES,
  XP_DAILY_PER_EXERCISE,
  XP_PER_SKILL_UNLOCK,
  dailyXpCapBreakdown,
  streakXpBonus,
  xpLevelFromTotal,
} from '../types/index.js';
import {
  ACTIVITY_META_POINTS_PER_ACTIVITY,
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_NOTE_DAILY_XP_CAP,
  WORKOUT_DAILY_XP,
  WORKOUT_DAILY_XP_MAX,
  WORKOUT_DAILY_XP_MIN,
  QUICK_NOTE_META_POINTS,
  QUICK_NOTE_XP,
  computeQuickNoteReward,
} from '../../../shared/economy/activity-xp.js';
import { isValidDailyWorkoutXp } from '../../../shared/economy/workout-xp.js';
import { resetXpDiarioIfNeeded } from './gamification.js';
import { addWeeklyMoedas, addWeeklyXp } from './weekly-stats.js';

/** Garante uma carteira numérica de Folhas no documento do usuário. */
export function ensureMoedaWallet(user: UserRecord): void {
  if (!user.cosmeticos || typeof user.cosmeticos !== 'object') {
    user.cosmeticos = { ...DEFAULT_COSMETICOS } as UserRecord['cosmeticos'];
  }

  if (typeof user.cosmeticos.moedas !== 'number' || Number.isNaN(user.cosmeticos.moedas)) {
    user.cosmeticos.moedas = 0;
  }

  if (
    typeof user.cosmeticos.moedas_xp_blocos !== 'number' ||
    Number.isNaN(user.cosmeticos.moedas_xp_blocos)
  ) {
    user.cosmeticos.moedas_xp_blocos = 0;
  }

  if (
    typeof user.cosmeticos.moedas_total_ganhas !== 'number' ||
    Number.isNaN(user.cosmeticos.moedas_total_ganhas)
  ) {
    // Conta antiga sem histórico: o saldo atual é o piso do vitalício real.
    user.cosmeticos.moedas_total_ganhas = user.cosmeticos.moedas;
  }
}

/** Total vitalício de Folhas recebidas, sem descontar gastos. */
export function readLifetimeMoedas(user: {
  gamificacao: { nivel_xp: number };
  cosmeticos?: {
    moedas?: number | null;
    moedas_xp_blocos?: number | null;
    moedas_total_ganhas?: number | null;
  } | null;
}): number {
  const saldo = readMoedaBalance(user);
  const total = user.cosmeticos?.moedas_total_ganhas;
  return typeof total === 'number' && !Number.isNaN(total) ? Math.max(total, saldo) : saldo;
}

/** Saldo de Folhas — sempre usa valor persistido após a primeira sincronização. */
export function readMoedaBalance(user: {
  gamificacao: { nivel_xp: number };
  cosmeticos?: { moedas?: number | null; moedas_xp_blocos?: number | null } | null;
}): number {
  const stored = user.cosmeticos?.moedas;
  if (typeof stored === 'number' && !Number.isNaN(stored)) return stored;
  return Math.floor(Math.max(0, user.gamificacao.nivel_xp) / MOEDA_XP_STEP);
}

export function getDailyXpCapBreakdownForUser(user: UserRecord) {
  const level = xpLevelFromTotal(user.gamificacao.nivel_xp);
  const achievementsUnlocked = user.gamificacao.conquistas?.length ?? 0;
  return dailyXpCapBreakdown(level, 0, achievementsUnlocked);
}

function getDailyXpCapForUser(user: UserRecord): number {
  return getDailyXpCapBreakdownForUser(user).total;
}

function ensureActivityPoolFields(user: UserRecord): void {
  resetXpDiarioIfNeeded(user);
  if (typeof user.xp_diario.activity_ganho_hoje !== 'number') {
    user.xp_diario.activity_ganho_hoje = 0;
  }
  if (typeof user.xp_diario.activity_pontos_hoje !== 'number') {
    user.xp_diario.activity_pontos_hoje = 0;
  }
  if (typeof user.xp_diario.workout_awarded_today !== 'boolean') {
    user.xp_diario.workout_awarded_today = false;
  }
  if (
    user.xp_diario.workout_reward_xp != null &&
    !isValidDailyWorkoutXp(Number(user.xp_diario.workout_reward_xp))
  ) {
    user.xp_diario.workout_reward_xp = undefined;
  }
  if (!Array.isArray(user.xp_diario.note_rewarded_ids)) {
    user.xp_diario.note_rewarded_ids = [];
  }
}

function creditXp(user: UserRecord, amount: number): number {
  if (amount <= 0) return 0;
  user.xp_diario.ganho_hoje += amount;
  user.gamificacao.nivel_xp += amount;
  addWeeklyXp(user, amount);
  return amount;
}

/** Crédito de XP de treino (fora do pool 100). Exportado p/ claim diário. */
export function creditXpForWorkout(user: UserRecord, amount: number): number {
  ensureActivityPoolFields(user);
  return creditXp(user, amount);
}

export function readWorkoutRewardXp(user: UserRecord): number | null {
  ensureActivityPoolFields(user);
  const value = user.xp_diario.workout_reward_xp;
  return value != null && isValidDailyWorkoutXp(Number(value)) ? Number(value) : null;
}

export function markWorkoutAwardedToday(user: UserRecord, xp: number): void {
  ensureActivityPoolFields(user);
  user.xp_diario.workout_awarded_today = true;
  if (isValidDailyWorkoutXp(xp)) {
    user.xp_diario.workout_reward_xp = xp;
  }
}

/**
 * Loja / habilidades — XP misc fora do pool de atividades e do treino diário.
 * Mantém o teto legado baseado em nível+conquistas contra `ganho_hoje` para
 * compras na loja (anti-abuso leve); treino/atividades não usam mais isto.
 */
export function awardDailyXp(user: UserRecord, amount: number): number {
  if (amount <= 0) return 0;
  resetXpDiarioIfNeeded(user);

  const cap = getDailyXpCapForUser(user);
  const remaining = Math.max(0, cap - user.xp_diario.ganho_hoje);
  const awarded = Math.min(amount, remaining);
  if (awarded <= 0) return 0;

  return creditXp(user, awarded);
}

/**
 * XP interno de Atividades, Notas Rápidas e bônus de rotina (teto diário 500).
 */
export function awardActivityXp(user: UserRecord, amount: number): number {
  if (amount <= 0) return 0;
  ensureActivityPoolFields(user);

  const used = readActivityXpToday(user);
  const remaining = Math.max(0, ACTIVITY_NOTE_DAILY_XP_CAP - used);
  const awarded = Math.min(amount, remaining);
  if (awarded <= 0) return 0;

  user.xp_diario.activity_ganho_hoje = used + awarded;
  return creditXp(user, awarded);
}

export function readActivityXpToday(user: UserRecord): number {
  ensureActivityPoolFields(user);
  const activityXp = Math.max(
    0,
    Math.min(ACTIVITY_NOTE_DAILY_XP_CAP, Math.floor(user.xp_diario.activity_ganho_hoje ?? 0)),
  );
  user.xp_diario.activity_ganho_hoje = activityXp;
  return activityXp;
}

export function readActivityMetaPointsToday(user: UserRecord): number {
  ensureActivityPoolFields(user);
  return Math.max(0, Math.min(ACTIVITY_META_POINTS_TARGET, user.xp_diario.activity_pontos_hoje ?? 0));
}

export function awardActivityMetaPoints(user: UserRecord, amount = ACTIVITY_META_POINTS_PER_ACTIVITY): number {
  ensureActivityPoolFields(user);
  const current = readActivityMetaPointsToday(user);
  const awarded = Math.min(Math.max(0, Math.floor(amount)), Math.max(0, ACTIVITY_META_POINTS_TARGET - current));
  user.xp_diario.activity_pontos_hoje = current + awarded;
  return awarded;
}

export function activityPoolRemaining(user: UserRecord): number {
  return Math.max(0, ACTIVITY_NOTE_DAILY_XP_CAP - readActivityXpToday(user));
}

/**
 * Economy 2.0 — helper síncrono (testes / fallback). Preferir
 * `awardFirstWorkoutXpOfDay` no complete de treino (claim atômico + RNG).
 */
export function awardWorkoutDailyXp(user: UserRecord, xpAmount?: number): number {
  ensureActivityPoolFields(user);
  if (user.xp_diario.workout_awarded_today) return 0;
  const xp =
    xpAmount != null && isValidDailyWorkoutXp(xpAmount)
      ? xpAmount
      : readWorkoutRewardXp(user) ?? WORKOUT_DAILY_XP_MIN;
  markWorkoutAwardedToday(user, xp);
  return creditXp(user, xp);
}

/**
 * Modelo em memória usado pelos testes da regra; produção usa a RPC atômica
 * `award_quick_note_atomic` para gravar XP, pontos e id em uma transação.
 */
export function awardQuickNoteReward(user: UserRecord, itemId: string): { xp: number; metaPoints: number } {
  const id = String(itemId ?? '').trim();
  if (!id) return { xp: 0, metaPoints: 0 };
  ensureActivityPoolFields(user);
  const rewarded = user.xp_diario.note_rewarded_ids ?? [];
  const result = computeQuickNoteReward({
    alreadyRewardedToday: rewarded.includes(id),
    activityXpToday: readActivityXpToday(user),
    activityPointsToday: readActivityMetaPointsToday(user),
  });
  if (rewarded.includes(id)) return result;
  const xp = awardActivityXp(user, QUICK_NOTE_XP);
  const metaPoints = awardActivityMetaPoints(user, QUICK_NOTE_META_POINTS);
  user.xp_diario.note_rewarded_ids = [...rewarded, id];
  return { xp, metaPoints };
}

/** @deprecated Economy 2.0 — treino usa awardWorkoutDailyXp (fixo 100 XP). */
export function applyWorkoutXpBreakdown(user: UserRecord, breakdown: XpBreakdown): number {
  const awarded = awardDailyXp(user, breakdown.total_bruto);
  breakdown.aplicado = awarded;

  let left = awarded;
  const aplicadoExercicios = Math.min(breakdown.exercicios, left);
  left -= aplicadoExercicios;
  const aplicadoStreak = Math.min(breakdown.streak, left);
  left -= aplicadoStreak;
  const aplicadoConquistas = Math.min(breakdown.conquistas, left);

  breakdown.aplicado_diario = aplicadoExercicios;
  breakdown.aplicado_extra = aplicadoStreak + aplicadoConquistas;
  return awarded;
}

/** @deprecated Economy 2.0 — prefer WORKOUT_DAILY_XP + awardWorkoutDailyXp. */
export function calculateWorkoutXpBreakdown(
  exerciseCount: number,
  streakAtual: number,
  newAchievements: string[],
): XpBreakdown {
  const exercicios =
    exerciseCount >= XP_DAILY_MIN_EXERCISES ? exerciseCount * XP_DAILY_PER_EXERCISE : 0;
  const streak = streakXpBonus(streakAtual);
  const conquistas = newAchievements.length * XP_ACHIEVEMENT_BONUS;
  const total_diario = exercicios;
  const total_extra = streak + conquistas;
  const total_bruto = total_diario + total_extra;

  return {
    exercicios,
    streak,
    conquistas,
    total_diario,
    total_extra,
    total_bruto,
    aplicado_diario: 0,
    aplicado_extra: 0,
    aplicado: 0,
  };
}

export function awardMoedaFromXp(user: UserRecord): number {
  ensureMoedaWallet(user);
  const blocks = Math.floor(user.gamificacao.nivel_xp / MOEDA_XP_STEP);
  const previous = user.cosmeticos.moedas_xp_blocos;
  const gained = Math.max(0, blocks - previous);
  if (gained > 0) {
    user.cosmeticos.moedas += gained;
    user.cosmeticos.moedas_total_ganhas = (user.cosmeticos.moedas_total_ganhas ?? 0) + gained;
    user.cosmeticos.moedas_xp_blocos = blocks;
    addWeeklyMoedas(user, gained);
  }
  return gained;
}

export function grantMoeda(user: UserRecord, amount: number): void {
  if (amount <= 0) return;
  ensureMoedaWallet(user);
  user.cosmeticos.moedas += amount;
  user.cosmeticos.moedas_total_ganhas = (user.cosmeticos.moedas_total_ganhas ?? 0) + amount;
  addWeeklyMoedas(user, amount);
}

export function grantGems(user: UserRecord, amount: number): number {
  if (amount <= 0) return 0;
  if (user.gems === undefined) return 0;
  const gained = Math.floor(amount);
  user.gems = (user.gems ?? 0) + gained;
  return gained;
}

export function awardSkillUnlockXp(user: UserRecord, newUnlockCount: number): number {
  if (newUnlockCount <= 0) return 0;
  return awardDailyXp(user, newUnlockCount * XP_PER_SKILL_UNLOCK);
}

export function countNewSkillUnlocks(previous: string[], next: string[]): number {
  const prev = new Set(previous);
  return next.filter((slug) => slug && !prev.has(slug)).length;
}

/**
 * Quest XP — credits nivel_xp directly, outside the daily cap.
 * Anti-farm comes from catalog finiteness + PK idempotency, not a dynamic cap.
 */
export function awardQuestXp(user: UserRecord, amount: number): number {
  if (amount <= 0) return 0;
  user.gamificacao.nivel_xp += amount;
  addWeeklyXp(user, amount);
  return amount;
}

/**
 * Presente Diário / recompensas fora de pools — XP + display `ganho_hoje`,
 * sem consumir activity pool nem treino diário.
 */
export function awardGiftXp(user: UserRecord, amount: number): number {
  if (amount <= 0) return 0;
  resetXpDiarioIfNeeded(user);
  return creditXp(user, amount);
}

export { ACTIVITY_META_POINTS_TARGET, ACTIVITY_NOTE_DAILY_XP_CAP, WORKOUT_DAILY_XP, WORKOUT_DAILY_XP_MIN, WORKOUT_DAILY_XP_MAX };
