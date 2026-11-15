/**
 * Presentes das missões diárias. Cada missão do dia concluída rende um presente para
 * coletar no Início; quanto mais difícil a missão, melhor o presente:
 * Comum = 1 recompensa, Épico = 3, Lendário = 4. Cada recompensa é um sorteio da caixa
 * (`loot-box.ts`): borda de perfil por raridade ou Folhas.
 */
export type MissionGiftTier = 'comum' | 'epico' | 'lendario';

export const MISSION_GIFT_REWARDS: Record<MissionGiftTier, number> = {
  comum: 1,
  epico: 3,
  lendario: 4,
};

export const MISSION_GIFT_LABEL: Record<MissionGiftTier, string> = {
  comum: 'Presente comum',
  epico: 'Presente épico',
  lendario: 'Presente lendário',
};

/** Dificuldade de cada missão diária. Missão nova sem entrada aqui dá presente comum. */
const DAILY_QUEST_GIFT: Record<string, MissionGiftTier> = {
  daily_any_action: 'comum',
  daily_routine_on_time: 'comum',
  daily_nutrition_meal: 'comum',
  daily_routine_3: 'epico',
  daily_train: 'epico',
  daily_routine_all: 'lendario',
};

export function missionGiftTier(questId: string, scope: string): MissionGiftTier | null {
  if (scope !== 'daily') return null;
  return DAILY_QUEST_GIFT[questId] ?? 'comum';
}
