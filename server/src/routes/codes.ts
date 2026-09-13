import { Router } from 'express';
import type { AuthRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { redeemCode } from '../services/code-redeem.js';
import { consumeAuthRateLimit } from '../services/auth-rate-limit.js';

export const codesRouter = Router();

codesRouter.use(requireAuth);

codesRouter.post('/redeem', async (req: AuthRequest, res) => {
  try {
    const rate = await consumeAuthRateLimit(
      req,
      { bucket: 'code-redeem', limit: 20, windowSeconds: 60, blockSeconds: 60 },
      req.userId,
    );
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retry_after_seconds));
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um instante.' });
      return;
    }

    const code = String(req.body?.code ?? '');
    const executionId = req.body?.execution_id;
    res.json(await redeemCode(req.userId!, code, executionId));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro ao resgatar código.';
    const status =
      error && typeof error === 'object' && 'status' in error
        ? Number((error as { status?: number }).status) || 500
        : 500;
    if (status >= 500) console.error('POST /api/codes/redeem error:', error);
    res.status(status).json({ error: message });
  }
});
