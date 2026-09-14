import { Router, type Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { claimMyPlantPassive, getMyPlantHome, waterMyPlant } from '../services/myplant.js';

export const plantRouter = Router();
plantRouter.use(requireAuth);

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readIdempotencyKey(req: AuthRequest): string | null {
  const value = req.body?.idempotency_key;
  return typeof value === 'string' && UUID_PATTERN.test(value) ? value : null;
}

function sendError(res: Response, error: unknown, fallback: string) {
  const status = error && typeof error === 'object' && 'status' in error
    ? Number((error as { status?: number }).status) || 500
    : 500;
  res.status(status).json({ error: error instanceof Error ? error.message : fallback });
}

plantRouter.get('/home', async (req: AuthRequest, res) => {
  try {
    res.json(await getMyPlantHome(req.userId!));
  } catch (error) {
    console.error('GET /api/plant/home error:', error);
    sendError(res, error, 'Erro ao carregar sua planta.');
  }
});

plantRouter.post('/water', async (req: AuthRequest, res) => {
  const idempotencyKey = readIdempotencyKey(req);
  if (!idempotencyKey) {
    res.status(400).json({ error: 'Chave de idempotência inválida.' });
    return;
  }
  try {
    res.json(await waterMyPlant(req.userId!, Number(req.body?.amount_ml), idempotencyKey));
  } catch (error) {
    console.error('POST /api/plant/water error:', error);
    sendError(res, error, 'Erro ao regar sua planta.');
  }
});

plantRouter.post('/passive/claim', async (req: AuthRequest, res) => {
  const idempotencyKey = readIdempotencyKey(req);
  if (!idempotencyKey) {
    res.status(400).json({ error: 'Chave de idempotência inválida.' });
    return;
  }
  try {
    res.json(await claimMyPlantPassive(req.userId!, idempotencyKey));
  } catch (error) {
    console.error('POST /api/plant/passive/claim error:', error);
    sendError(res, error, 'Erro ao coletar as Folhas.');
  }
});
