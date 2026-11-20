import { describe, expect, it } from 'vitest';
import { normalizeRoutineBlock, DEFAULT_ROUTINE_REMINDER } from '../../shared/routine/index.js';
import { routineCoversPlanReminders } from '../../shared/reminders.js';
import { LOOT_LEAVES_MAX, LOOT_LEAVES_MIN } from '../../shared/economy/loot-box.js';
import { MISSION_GIFT_REWARDS } from '../../shared/economy/mission-gift.js';

const base = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Almoço',
  start_time: '12:00',
  duration_min: 45,
  weekdays: [1, 2, 3],
  reminder: DEFAULT_ROUTINE_REMINDER,
};

describe('plan_ref dos blocos da rotina', () => {
  it('preserva uma origem válida e descarta lixo', () => {
    const ok = normalizeRoutineBlock({ ...base, plan_ref: 'nutrition:lunch' });
    expect(ok.ok && ok.block.plan_ref).toBe('nutrition:lunch');
    const bad = normalizeRoutineBlock({ ...base, plan_ref: 'DROP TABLE' });
    expect(bad.ok && bad.block.plan_ref).toBeNull();
  });

  it('a rotina só cobre os avisos do plano quando o bloco do plano avisa', () => {
    const block = { plan_ref: 'training', start_time: '19:00', reminder: { ...DEFAULT_ROUTINE_REMINDER }, archived_at: null };
    expect(routineCoversPlanReminders([block], 'training')).toBe(true);
    expect(routineCoversPlanReminders([block], 'nutrition')).toBe(false);
    expect(routineCoversPlanReminders([{ ...block, reminder: { ...block.reminder, enabled: false } }], 'training')).toBe(false);
    expect(routineCoversPlanReminders([{ ...block, archived_at: '2026-11-01' }], 'training')).toBe(false);
  });
});

describe('Folhas dos presentes', () => {
  it('limita o máximo por tipo de presente (comum 55, épico 165, lendário 220)', () => {
    expect(LOOT_LEAVES_MIN).toBe(10);
    expect(LOOT_LEAVES_MAX * MISSION_GIFT_REWARDS.comum).toBe(55);
    expect(LOOT_LEAVES_MAX * MISSION_GIFT_REWARDS.epico).toBe(165);
    expect(LOOT_LEAVES_MAX * MISSION_GIFT_REWARDS.lendario).toBe(220);
  });
});
