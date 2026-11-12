import { getSupabase } from '../db.js';
import { User } from '../domain/User.js';

export interface AdminTestState {
  evolutionPreview: boolean;
  evolutionClaimedLevels: number[];
  missionPreviewId: string | null;
}

export async function getAdminTestState(userId: string): Promise<AdminTestState | null> {
  const user = await User.findById(userId, { lean: true });
  if (user?.role !== 'admin') return null;
  const { data, error } = await getSupabase()
    .from('admin_test_state')
    .select('evolution_preview_enabled,evolution_claimed_levels,mission_preview_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    evolutionPreview: data.evolution_preview_enabled === true,
    evolutionClaimedLevels: Array.isArray(data.evolution_claimed_levels)
      ? data.evolution_claimed_levels.map(Number)
      : [],
    missionPreviewId: typeof data.mission_preview_id === 'string' ? data.mission_preview_id : null,
  };
}

export async function claimAdminTestLevelRewards(userId: string, levels: number[]) {
  const { data, error } = await getSupabase().rpc('claim_admin_test_level_rewards', {
    p_user_id: userId,
    p_levels: levels,
  });
  if (error) throw error;
  return Array.isArray(data) ? data.map(Number) : [];
}

export async function consumeAdminMissionPreview(userId: string, questId: string): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from('admin_test_state')
    .update({ mission_preview_id: null, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('mission_preview_id', questId)
    .select('user_id')
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
