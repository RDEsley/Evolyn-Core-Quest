import { Router } from 'express';
import type { AuthRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { claimDailyGift, getDailyGiftStatus } from '../services/daily-gift.js';

export const dailyGiftRouter = Router();

dailyGiftRouter.use(requireAuth);

dailyGiftRouter.get('/status', async (req: AuthRequest, res) => {
  try {
    const status = await getDailyGiftStatus(req.userId!);
    res.json(status);
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500;
    console.error('GET /api/daily-gift/status error:', error);
    res.status(status).json({
      error: status === 404 ? 'Usuário não encontrado.' : 'Erro ao consultar presente diário.',
    });
  }
});

dailyGiftRouter.post('/claim', async (req: AuthRequest, res) => {
  try {
    const result = await claimDailyGift(req.userId!);
    res.json(result);
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500;
    const message =
      error instanceof Error ? error.message : 'Erro ao resgatar presente diário.';
    console.error('POST /api/daily-gift/claim error:', error);
    res.status(status).json({ error: message });
  }
});
