import { Router, type Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { consumeAuthRateLimit } from '../services/auth-rate-limit.js';
import {
  claimDailyGoal,
  claimHarvest,
  getDailyGoals,
  getHarvestStatus,
  purchaseFolga,
  redeemRewardCode,
} from '../services/rewards.js';
import { getHomeSnapshot } from '../services/home.js';

export const rewardsRouter = Router();
rewardsRouter.use(requireAuth);

function fail(res: Response, label: string, error: unknown) {
  const status =
    error && typeof error === 'object' && 'status' in error ? Number((error as { status?: number }).status) || 500 : 500;
  if (status >= 500) console.error(`${label} error:`, error);
  res.status(status).json({ error: status >= 500 ? 'Não foi possível concluir agora.' : (error as Error).message });
}

rewardsRouter.get('/harvest', async (req: AuthRequest, res) => {
  try {
    res.json(await getHarvestStatus(req.userId!));
  } catch (error) {
    fail(res, 'GET /api/rewards/harvest', error);
  }
});

rewardsRouter.post('/harvest', async (req: AuthRequest, res) => {
  try {
    res.json(await claimHarvest(req.userId!));
  } catch (error) {
    fail(res, 'POST /api/rewards/harvest', error);
  }
});

rewardsRouter.get('/goals', async (req: AuthRequest, res) => {
  try {
    res.json(await getDailyGoals(req.userId!));
  } catch (error) {
    fail(res, 'GET /api/rewards/goals', error);
  }
});

rewardsRouter.post('/goals/:goal/claim', async (req: AuthRequest, res) => {
  try {
    res.json(await claimDailyGoal(req.userId!, String(req.params.goal)));
  } catch (error) {
    fail(res, 'POST /api/rewards/goals/:goal/claim', error);
  }
});

rewardsRouter.post('/codes/redeem', async (req: AuthRequest, res) => {
  try {
    const rate = await consumeAuthRateLimit(
      req,
      { bucket: 'reward-code', limit: 8, windowSeconds: 600, blockSeconds: 900 },
      req.userId,
    );
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retry_after_seconds));
      res.status(429).json({ error: 'Muitas tentativas. Tente de novo mais tarde.' });
      return;
    }
    res.json(await redeemRewardCode(req.userId!, String(req.body?.code ?? '')));
  } catch (error) {
    fail(res, 'POST /api/rewards/codes/redeem', error);
  }
});

rewardsRouter.post('/folga', async (req: AuthRequest, res) => {
  try {
    res.json(await purchaseFolga(req.userId!));
  } catch (error) {
    fail(res, 'POST /api/rewards/folga', error);
  }
});

/** Painel do Início (montado em /api/home). */
export const homeRouter = Router();
homeRouter.use(requireAuth);
homeRouter.get('/', async (req: AuthRequest, res) => {
  try {
    res.json(await getHomeSnapshot(req.userId!));
  } catch (error) {
    fail(res, 'GET /api/home', error);
  }
});
