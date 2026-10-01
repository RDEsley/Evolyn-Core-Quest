import { fetchJson } from './client';
import type { ActivitySchedule, DayGuideItem, EvolynInsight } from '@shared/activities';

export type DayGuideEntry = Omit<DayGuideItem, 'score'>;

export interface DaySnapshot {
  day_key: string;
  dia_ativo_garantido: boolean;
  streak_atual: number;
  streak_maior: number;
  xp_hoje: number;
  /** Meta em pontos; controla o Presente Diário. */
  activity_points_today?: number;
  activity_points_target?: number;
  /** XP interno independente da Meta. */
  activity_xp_today?: number;
  activity_xp_cap?: number;
  /** true = meta 100 atingida e presente ainda não resgatado. */
  daily_gift_ready?: boolean;
  /** Missão em destaque (assignments reais) — evita fetch extra na Home. */
  featured_quest?: {
    id: string;
    scope: 'daily' | 'weekly' | 'monthly';
    title: string;
    description: string;
    goal: number;
    xp: number;
    progress: number;
    claimed: boolean;
  } | null;
  treino_hoje: boolean;
  occurrences: import('@shared/activities').ActivityOccurrence[];
  routines: Array<{
    id: string;
    name: string;
    icon: string;
    color: string;
    items_total: number;
    items_done: number;
    scheduled_today: boolean;
    schedule: ActivitySchedule;
  }>;
  /** "A seguir" — primary suggestion, plus an optional secondary preview. */
  next_up: DayGuideEntry[];
  week: Array<{
    day_key: string;
    active: boolean;
    workouts: number;
    activities: number;
    xp: number;
    frozen: boolean;
  }>;
  dias_ativos_30: number;
  insight: EvolynInsight | null;
  momentum?: {
    current_period: 'manha' | 'tarde' | 'noite';
    periods: {
      manha: { planned: number; done: number };
      tarde: { planned: number; done: number };
      noite: { planned: number; done: number };
    };
  };
  week_retro?: {
    active_days: number;
    active_days_prev: number;
    workouts: number;
    workouts_prev: number;
    activities: number;
    activities_prev: number;
    xp: number;
    xp_prev: number;
    best_day: string | null;
    best_day_xp: number;
  };
}

export function getDaySnapshot(): Promise<DaySnapshot> {
  return fetchJson('/day');
}

export function getInsights(): Promise<EvolynInsight[]> {
  return fetchJson('/insights');
}
