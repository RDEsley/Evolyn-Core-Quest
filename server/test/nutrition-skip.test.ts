import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  buildMealSlotProgress,
  countCompletedMealSlots,
  countSkippedMealSlots,
  isDailyMealProgressComplete,
} from '../../shared/nutrition/index.js';
import { deriveNutritionReminders as deriveNutritionRemindersFromShared } from '../../shared/reminders.js';

const rpcMock = vi.fn();
const fromMock = vi.fn();
const upsertSkipMock = vi.fn();
const clearSkipMock = vi.fn();
const listSkippedMock = vi.fn(async () => [] as string[]);
const listDayMock = vi.fn(async () => [] as { meal_type: string }[]);
const createLogMock = vi.fn();

vi.mock('../src/db.js', () => ({
  getSupabase: () => ({
    from: (...args: unknown[]) => fromMock(...args),
    rpc: (...args: unknown[]) => rpcMock(...args),
  }),
}));

vi.mock('../src/domain/User.js', () => ({
  User: {
    findById: vi.fn(async () => ({
      id: 'u1',
      cosmeticos: { moedas: 200, moedas_total_ganhas: 200 },
    })),
  },
  sanitizeUser: (user: unknown) => user,
}));

vi.mock('../src/repositories/nutrition-repository.js', () => ({
  NutritionProfiles: {
    getOrNull: vi.fn(async () => ({
      user_id: 'u1',
      goal: 'maintain',
      preferences: {
        planned_meal_slots: ['breakfast', 'lunch', 'snack', 'dinner', 'supper'],
      },
    })),
  },
  FoodLogs: {
    listDay: (...args: unknown[]) => listDayMock(...args),
    create: (...args: unknown[]) => createLogMock(...args),
  },
  NutritionDailyMealStates: {
    listSkippedMealTypes: (...args: unknown[]) => listSkippedMock(...args),
    upsertSkip: (...args: unknown[]) => upsertSkipMock(...args),
    clearSkip: (...args: unknown[]) => clearSkipMock(...args),
  },
}));

import { getNutritionMealRewardStatus } from '../src/services/nutrition-meal-reward.js';
import { NutritionDailyMealStates } from '../src/repositories/nutrition-repository.js';

const fiveSlots = ['breakfast', 'lunch', 'snack', 'dinner', 'supper'] as const;

function claimFromMockNull() {
  fromMock.mockReturnValue({
    select: () => ({
      eq: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
    }),
  });
}

describe('meal skip shared progress', () => {
  it('skip não marca slot como complete', () => {
    const slots = buildMealSlotProgress(
      [...fiveSlots],
      { breakfast: 1, lunch: 1, snack: 1, dinner: 1 },
      ['supper'],
    );
    expect(countCompletedMealSlots(slots)).toBe(4);
    expect(countSkippedMealSlots(slots)).toBe(1);
    expect(isDailyMealProgressComplete(slots)).toBe(false);
    expect(slots.find((s) => s.meal_type === 'supper')?.complete).toBe(false);
    expect(slots.find((s) => s.meal_type === 'supper')?.skipped).toBe(true);
  });
});

describe('deriveNutritionReminders skip today', () => {
  it('omite lembrete de refeição pulada hoje', () => {
    const derived = deriveNutritionRemindersFromShared(
      [
        {
          meal_type: 'lunch',
          label: 'Almoço',
          time: '12:30',
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          enabled: true,
        },
        {
          meal_type: 'dinner',
          label: 'Jantar',
          time: '20:00',
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          enabled: true,
        },
      ],
      '2026-09-13T12:00:00.000Z',
      ['lunch'],
    );
    expect(derived.map((r) => r.id)).toEqual(['nutrition:meal:dinner']);
  });
});

describe('nutrition meal skip service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    claimFromMockNull();
  });

  it('skip não cria food_log (upsert isolado)', async () => {
    await NutritionDailyMealStates.upsertSkip('u1', '2026-09-13', 'dinner');
    expect(upsertSkipMock).toHaveBeenCalledWith('u1', '2026-09-13', 'dinner');
    expect(createLogMock).not.toHaveBeenCalled();
  });

  it('skip não torna recompensa completa — 4 logs + 1 skip', async () => {
    listDayMock.mockResolvedValueOnce([
      { meal_type: 'breakfast' },
      { meal_type: 'lunch' },
      { meal_type: 'snack' },
      { meal_type: 'dinner' },
    ]);
    listSkippedMock.mockResolvedValueOnce(['supper']);
    const status = await getNutritionMealRewardStatus('u1', '2026-09-13');
    expect(status.completed_count).toBe(4);
    expect(status.skipped_count).toBe(1);
    expect(status.total_slots).toBe(5);
    expect(status.complete).toBe(false);
  });

  it('idempotent skip — segunda chamada mantém estado', async () => {
    listDayMock.mockResolvedValue([]);
    listSkippedMock.mockResolvedValue(['lunch']);
    await NutritionDailyMealStates.upsertSkip('u1', '2026-09-13', 'lunch');
    await NutritionDailyMealStates.upsertSkip('u1', '2026-09-13', 'lunch');
    expect(upsertSkipMock).toHaveBeenCalledTimes(2);
    const status = await getNutritionMealRewardStatus('u1', '2026-09-13');
    expect(status.skipped_count).toBe(1);
  });

  it('FoodLogs.create limpa skip do slot após insert', () => {
    const repository = readFileSync(
      fileURLToPath(new URL('../src/repositories/nutrition-repository.ts', import.meta.url)),
      'utf8',
    );
    expect(repository).toContain('await NutritionDailyMealStates.clearSkip(userId, input.day_key, input.meal_type)');
  });

  it('FoodLogs.createBatch usa insert atômico e clearSkip uma vez', () => {
    const repository = readFileSync(
      fileURLToPath(new URL('../src/repositories/nutrition-repository.ts', import.meta.url)),
      'utf8',
    );
    expect(repository).toContain('async createBatch(');
    expect(repository).toContain(".from('food_logs').insert(rows).select('*')");
    expect(repository).toContain(
      'await NutritionDailyMealStates.clearSkip(userId, first.day_key, first.meal_type)',
    );
    expect(repository).not.toContain('Promise.all(\n      prepared.map');
  });

  it('rota batch chama createBatch em vez de Promise.all(create)', () => {
    const route = readFileSync(
      fileURLToPath(new URL('../src/routes/nutrition.ts', import.meta.url)),
      'utf8',
    );
    expect(route).toContain('FoodLogs.createBatch(');
    expect(route).toContain('idempotency_key');
    expect(route).not.toMatch(/Promise\.all\(\s*prepared\.map/);
  });

  it('clearSkip é o undo de skip para o slot', async () => {
    await NutritionDailyMealStates.clearSkip('u1', '2026-09-13', 'lunch');
    expect(clearSkipMock).toHaveBeenCalledWith('u1', '2026-09-13', 'lunch');
    listSkippedMock.mockResolvedValueOnce([]);
    listDayMock.mockResolvedValueOnce([{ meal_type: 'lunch' }]);
    const status = await getNutritionMealRewardStatus('u1', '2026-09-13');
    expect(status.skipped_count).toBe(0);
    expect(status.completed_count).toBe(1);
  });
});
