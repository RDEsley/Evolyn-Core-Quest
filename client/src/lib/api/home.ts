import type { DailyGoal, HarvestStatus, QuestStatus } from './rewards';
import { fetchJson } from './client';

export interface HomeSnapshot {
  day_key: string;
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
