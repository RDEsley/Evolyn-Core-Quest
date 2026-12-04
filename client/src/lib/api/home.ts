import type { DailyGoal, HarvestStatus, QuestStatus } from './rewards';
import { fetchJson } from './client';

export interface HomeSnapshot {
  day_key: string;
  /** Último dia com atividade (ou o dia em que a conta foi criada). */
  last_active?: string | null;
  week: {
    start: string;
    days: string[];
    active: string[];
    goal: number;
    secured: boolean;
    streak: number;
    best: number;
  };
  harvest: HarvestStatus;
  goals: DailyGoal[];
  quests: QuestStatus[];
}

export const getHomeSnapshot = () => fetchJson<HomeSnapshot>('/home');
