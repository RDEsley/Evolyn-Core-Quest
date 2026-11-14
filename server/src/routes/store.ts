import { Router, type Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import {
  buyPet,
  equipPet,
  exchangeGolden,
  listPaidPacks,
  listPets,
  startCheckout,
} from '../services/store.js';
import { GOLDEN_EXCHANGE_OFFERS } from '../../../shared/economy/store.js';

export const storeRouter = Router();
storeRouter.use(requireAuth);

function fail(res: Response, label: string, error: unknown) {
  const status =
    error && typeof error === 'object' && 'status' in error ? Number((error as { status?: number }).status) || 500 : 500;
  if (status >= 500 && status !== 503) console.error(`${label} error:`, error);
  res.status(status).json({ error: status >= 500 && status !== 503 ? 'Não foi possível concluir agora.' : (error as Error).message });
}

storeRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const pets = await listPets(req.userId!);
    res.json({ pets, exchange: GOLDEN_EXCHANGE_OFFERS, ...listPaidPacks() });
  } catch (error) {
    fail(res, 'GET /api/store', error);
  }
});

storeRouter.get('/pets', async (req: AuthRequest, res) => {
  try {
    res.json(await listPets(req.userId!));
  } catch (error) {
    fail(res, 'GET /api/store/pets', error);
  }
});

storeRouter.post('/pets/:id/equip', async (req: AuthRequest, res) => {
  try {
    res.json(await equipPet(req.userId!, req.params.id));
  } catch (error) {
    fail(res, 'POST /api/store/pets/:id/equip', error);
  }
});

storeRouter.post('/pets/:id/buy', async (req: AuthRequest, res) => {
  try {
    res.json(await buyPet(req.userId!, req.params.id));
  } catch (error) {
    fail(res, 'POST /api/store/pets/:id/buy', error);
  }
});

storeRouter.post('/exchange', async (req: AuthRequest, res) => {
  try {
    res.json(await exchangeGolden(req.userId!, req.body?.offer_id));
  } catch (error) {
    fail(res, 'POST /api/store/exchange', error);
  }
});

storeRouter.post('/checkout', async (req: AuthRequest, res) => {
  try {
    startCheckout(req.body?.pack_id);
  } catch (error) {
    fail(res, 'POST /api/store/checkout', error);
  }
});
