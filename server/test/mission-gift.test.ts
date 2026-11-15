import { describe, expect, it } from 'vitest';
import { MISSION_GIFT_REWARDS, missionGiftTier } from '../../shared/economy/mission-gift.js';
import { rollMissionGift } from '../src/services/quests.js';
import { DEFAULT_COSMETICOS } from '../../shared/types/index.js';
import type { UserRecord } from '../src/domain/User.js';

const user = {
  id: 'u1',
  gamificacao: { nivel_xp: 0, conquistas: [] },
  cosmeticos: { ...DEFAULT_COSMETICOS, desbloqueados: [] },
} as unknown as UserRecord;

describe('presentes das missões diárias', () => {
  it('Comum dá 1 recompensa, Épico 3 e Lendário 4', () => {
    expect(rollMissionGift(user, 'comum')).toHaveLength(1);
    expect(rollMissionGift(user, 'epico')).toHaveLength(3);
    expect(rollMissionGift(user, 'lendario')).toHaveLength(MISSION_GIFT_REWARDS.lendario);
  });

  it('não repete a mesma borda dentro do presente', () => {
    for (let i = 0; i < 200; i += 1) {
      const ids = rollMissionGift(user, 'lendario').map((reward) => reward.cosmetic_id).filter(Boolean);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('só missões diárias têm presente; as mais difíceis dão presentes melhores', () => {
    expect(missionGiftTier('weekly_secured', 'weekly')).toBeNull();
    expect(missionGiftTier('daily_any_action', 'daily')).toBe('comum');
    expect(missionGiftTier('daily_train', 'daily')).toBe('epico');
    expect(missionGiftTier('daily_routine_all', 'daily')).toBe('lendario');
  });
});
