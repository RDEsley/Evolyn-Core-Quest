import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_META_POINTS_PER_ACTIVITY,
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_NOTE_DAILY_XP_CAP,
  ACTIVITY_XP_AFTER_HIGH_TIER,
  ACTIVITY_XP_FULL_HIGH,
  ACTIVITY_XP_HIGH_REWARD_COUNT,
  ACTIVITY_XP_MINIMUM_HIGH,
  QUICK_NOTE_META_POINTS,
  QUICK_NOTE_XP,
  computeActivityMetaPoints,
  computeActivityXpReward,
} from '../../shared/economy/activity-xp.js';
import { awardActivityMetaPoints, awardActivityXp, awardQuickNoteReward } from '../src/services/economy.js';
import type { UserRecord } from '../src/domain/User.js';
import { DEFAULT_COSMETICOS, DEFAULT_XP_DIARIO } from '../../shared/types/index.js';
import { getTodaySaoPaulo } from '../../shared/utils/timezone.js';

const today = getTodaySaoPaulo();

function makeUser(): UserRecord {
  return {
    id: 'activity-meta-test',
    email: 'meta@test.local',
    nome: 'Meta',
    gamificacao: { nivel_xp: 0, streak_atual: 0, streak_maior: 0, total_minutos: 0, conquistas: [] },
    xp_diario: { ...DEFAULT_XP_DIARIO, data_reset: today, ganho_hoje: 0, activity_ganho_hoje: 0, activity_pontos_hoje: 0, note_rewarded_ids: [] },
    cosmeticos: { ...DEFAULT_COSMETICOS, moedas: 0, moedas_xp_blocos: 0, moedas_total_ganhas: 0 },
    inventario: { itens: [] },
    gems: 0,
    preferencias: {},
  } as UserRecord;
}

describe('Activity Meta points are separate from Activity XP', () => {
  it('uses centralized constants for the new daily goal and XP tiers', () => {
    expect(ACTIVITY_META_POINTS_TARGET).toBe(100);
    expect(ACTIVITY_META_POINTS_PER_ACTIVITY).toBe(20);
    expect(QUICK_NOTE_META_POINTS).toBe(5);
    expect(ACTIVITY_XP_HIGH_REWARD_COUNT).toBe(5);
    expect(ACTIVITY_XP_FULL_HIGH).toBe(50);
    expect(ACTIVITY_XP_MINIMUM_HIGH).toBe(25);
    expect(ACTIVITY_XP_AFTER_HIGH_TIER).toBe(5);
    expect(QUICK_NOTE_XP).toBe(5);
    expect(ACTIVITY_NOTE_DAILY_XP_CAP).toBe(500);
  });

  it('awards the first five full activities 50 XP and 20 points each', () => {
    const user = makeUser();
    for (let index = 0; index < ACTIVITY_XP_HIGH_REWARD_COUNT; index += 1) {
      const reward = computeActivityXpReward({
        kind: 'full',
        alreadyRewardedToday: false,
        distinctActivitiesToday: index,
        activityXpToday: user.xp_diario.activity_ganho_hoje ?? 0,
      });
      expect(reward.xp).toBe(50);
      expect(computeActivityMetaPoints(true, user.xp_diario.activity_pontos_hoje ?? 0)).toBe(20);
      awardActivityXp(user, reward.xp);
      awardActivityMetaPoints(user);
    }
    expect(user.xp_diario.activity_ganho_hoje).toBe(250);
    expect(user.xp_diario.activity_pontos_hoje).toBe(100);
  });

  it('awards minimum activities 25 XP in the first tier and 5 afterward', () => {
    expect(computeActivityXpReward({
      kind: 'minimum', alreadyRewardedToday: false, distinctActivitiesToday: 0, activityXpToday: 0,
    }).xp).toBe(25);
    expect(computeActivityXpReward({
      kind: 'minimum', alreadyRewardedToday: false, distinctActivitiesToday: 5, activityXpToday: 250,
    }).xp).toBe(5);
    expect(computeActivityMetaPoints(true, 40)).toBe(20);
  });

  it('gives a repeated activity id no XP and no Meta points', () => {
    expect(computeActivityXpReward({
      kind: 'full', alreadyRewardedToday: true, distinctActivitiesToday: 1, activityXpToday: 50,
    }).xp).toBe(0);
    expect(computeActivityMetaPoints(false, 20)).toBe(0);
  });

  it('awards Quick Notes once by note id with 5 XP and 5 Meta points', () => {
    const user = makeUser();
    expect(awardQuickNoteReward(user, 'note-a')).toEqual({ xp: 5, metaPoints: 5 });
    expect(awardQuickNoteReward(user, 'note-a')).toEqual({ xp: 0, metaPoints: 0 });
    expect(awardQuickNoteReward(user, 'note-a')).toEqual({ xp: 0, metaPoints: 0 });
    expect(user.xp_diario.note_rewarded_ids).toEqual(['note-a']);
    expect(user.xp_diario.activity_ganho_hoje).toBe(5);
    expect(user.xp_diario.activity_pontos_hoje).toBe(5);
  });

  it('combines four activities and four Quick Notes to unlock 100 Meta points', () => {
    const user = makeUser();
    for (let index = 0; index < 4; index += 1) {
      const reward = computeActivityXpReward({
        kind: 'full', alreadyRewardedToday: false, distinctActivitiesToday: index,
        activityXpToday: user.xp_diario.activity_ganho_hoje ?? 0,
      });
      awardActivityXp(user, reward.xp);
      awardActivityMetaPoints(user);
    }
    for (let index = 0; index < 4; index += 1) awardQuickNoteReward(user, `note-${index}`);
    expect(user.xp_diario.activity_pontos_hoje).toBe(100);
    expect(user.xp_diario.activity_ganho_hoje).toBe(220);
  });

  it('clamps the final XP reward at 500 while points can still progress', () => {
    const user = makeUser();
    user.xp_diario.activity_ganho_hoje = 498;
    expect(awardQuickNoteReward(user, 'note-cap-a')).toEqual({ xp: 2, metaPoints: 5 });
    expect(user.xp_diario.activity_ganho_hoje).toBe(500);
    expect(awardQuickNoteReward(user, 'note-cap-b')).toEqual({ xp: 0, metaPoints: 5 });
    expect(user.xp_diario.activity_ganho_hoje).toBe(500);
    expect(user.xp_diario.activity_pontos_hoje).toBe(10);

    expect(computeActivityXpReward({
      kind: 'full', alreadyRewardedToday: false, distinctActivitiesToday: 5, activityXpToday: 498,
    }).xp).toBe(2);
    expect(computeActivityXpReward({
      kind: 'full', alreadyRewardedToday: false, distinctActivitiesToday: 6, activityXpToday: 500,
    }).xp).toBe(0);
    expect(computeActivityMetaPoints(true, 20)).toBe(20);
  });

  it('never awards more Meta points after reaching 100, even when XP is still available', () => {
    const user = makeUser();
    user.xp_diario.activity_pontos_hoje = 100;
    expect(awardQuickNoteReward(user, 'note-after-meta')).toEqual({ xp: 5, metaPoints: 0 });
    expect(user.xp_diario.activity_pontos_hoje).toBe(100);
    expect(user.xp_diario.activity_ganho_hoje).toBe(5);
  });

  it('resets XP, points, and rewarded note ids on the next Sao Paulo day', () => {
    const user = makeUser();
    user.xp_diario.data_reset = '2020-01-01';
    user.xp_diario.activity_ganho_hoje = 500;
    user.xp_diario.activity_pontos_hoje = 100;
    user.xp_diario.note_rewarded_ids = ['note-yesterday'];
    expect(awardQuickNoteReward(user, 'note-yesterday')).toEqual({ xp: 5, metaPoints: 5 });
    expect(user.xp_diario.data_reset).toBe(today);
    expect(user.xp_diario.activity_ganho_hoje).toBe(5);
    expect(user.xp_diario.activity_pontos_hoje).toBe(5);
    expect(user.xp_diario.note_rewarded_ids).toEqual(['note-yesterday']);
  });
});
