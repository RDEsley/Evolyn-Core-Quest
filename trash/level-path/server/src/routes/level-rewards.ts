import { Router } from 'express';
import type { AuthRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';
import {
  claimAllLevelRewards,
  claimLevelReward,
  getLevelRewardTrack,
} from '../services/level-rewards.js';

export const levelRewardsRouter = Router();

levelRewardsRouter.use(requireAuth);

levelRewardsRouter.get('/', async (req: AuthRequest, res) => {
  try {
    res.json(await getLevelRewardTrack(req.userId!));
  } catch (error) {
    console.error('GET /api/level-rewards error:', error);
    res.status((error as { status?: number }).status ?? 500).json({
      error: error instanceof Error ? error.message : 'Erro ao carregar o Caminho de Evolução.',
    });
  }
});

levelRewardsRouter.post('/claim-all', async (req: AuthRequest, res) => {
  try {
    res.json(await claimAllLevelRewards(req.userId!));
  } catch (error) {
    console.error('POST /api/level-rewards/claim-all error:', error);
    res.status((error as { status?: number }).status ?? 500).json({
      error: error instanceof Error ? error.message : 'Erro ao coletar recompensas.',
    });
  }
});

levelRewardsRouter.post('/:level/claim', async (req: AuthRequest, res) => {
  try {
    const level = Number(req.params.level);
    res.json(await claimLevelReward(req.userId!, level));
  } catch (error) {
    console.error('POST /api/level-rewards/:level/claim error:', error);
    res.status((error as { status?: number }).status ?? 500).json({
      error: error instanceof Error ? error.message : 'Erro ao coletar recompensa.',
    });
  }
});
