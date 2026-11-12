import { Router, type Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import {
  claimMyPlantGrowthReward,
  claimMyPlantGift,
  claimMyPlantPassive,
  harvestMyPlantLeaves,
  activateMyPlantBoost,
  getMyPlantCollection,
  getMyPlantHome,
  getMyPlantPhraseSlotCatalog,
  getMyPlantSettings,
  purchaseMyPlantPhraseSlot,
  renameMyPlant,
  updateMyPlantSettings,
  waterMyPlant,
  getMyPlantCatalog,
  getMyPlantJourney,
  purchaseMyPlantItem,
  activateMyPlantSpecies,
  type PlantActiveTarget,
} from '../services/myplant.js';

export const plantRouter = Router();
plantRouter.use(requireAuth);

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readIdempotencyKey(req: AuthRequest): string | null {
  const value = req.body?.idempotency_key;
  return typeof value === 'string' && UUID_PATTERN.test(value) ? value : null;
}

function readActiveTarget(req: AuthRequest): PlantActiveTarget | undefined {
  const { plant_id, active_revision } = req.body ?? {};
  if (plant_id === undefined && active_revision === undefined) return undefined;
  if (typeof plant_id !== 'string' || !UUID_PATTERN.test(plant_id) || !Number.isSafeInteger(active_revision) || active_revision < 0) {
    throw Object.assign(new Error('Identidade da árvore inválida. Atualize o jardim.'), { status: 400 });
  }
  return { plant_id, active_revision };
}

function readPendingLeafIds(req: AuthRequest): string[] | null {
  const ids = req.body?.leaf_ids;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100) return null;
  if (!ids.every((id: unknown) => typeof id === 'string' && UUID_PATTERN.test(id))) return null;
  return new Set(ids).size === ids.length ? ids : null;
}

function sendError(res: Response, error: unknown, fallback: string) {
  const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : fallback;
  const domains: Record<string, [number, string]> = {
    plant_selection_changed: [409, 'A árvore ativa mudou. Atualize o jardim antes de continuar.'],
    client_update_required: [409, 'Atualize o aplicativo para cuidar da árvore ativa.'],
    daily_care_incomplete: [409, 'Conclua o cuidado de hoje antes de ativar outra árvore.'],
    daily_water_complete: [409, 'A hidratação de hoje já está completa.'],
    idempotency_payload_changed: [409, 'Esta operação já pertence a outra ação. Atualize o jardim.'],
    garden_collection_unavailable: [503, 'A coleção de árvores estará disponível em breve.'],
    garden_item_already_owned: [409, 'Você já possui esse item.'],
    insufficient_balance: [409, 'Você ainda não tem Folhas suficientes.'],
    plant_not_owned: [404, 'Árvore não encontrada na sua coleção.'],
    myplant_reward_locked: [409, 'Essa recompensa ainda está bloqueada.'],
  };
  const domain = Object.keys(domains).find(code => message.includes(code));
  if (domain) { const [status, text] = domains[domain]!; res.status(status).json({ error: text, code: domain }); return; }
  const domainStatus = message.includes('myplant_reward_locked') ? 409 : undefined;
  const status = domainStatus ?? (error && typeof error === 'object' && 'status' in error
    ? Number((error as { status?: number }).status) || 500
    : 500);
  res.status(status).json({ error: status >= 500 ? fallback : message });
}

plantRouter.get('/catalog', async (req: AuthRequest, res) => {
  try { res.json(await getMyPlantCatalog(req.userId!)); }
  catch (error) { sendError(res, error, 'Não foi possível carregar o catálogo.'); }
});
plantRouter.get('/:id/journey', async (req: AuthRequest, res) => {
  if (!UUID_PATTERN.test(String(req.params.id))) { res.status(400).json({ error: 'Árvore inválida.' }); return; }
  try { res.json(await getMyPlantJourney(req.userId!, String(req.params.id))); }
  catch (error) { sendError(res, error, 'Não foi possível carregar a jornada.'); }
});
for (const category of ['species', 'cosmetics'] as const) {
  plantRouter.post(`/${category}/:key/purchase`, async (req: AuthRequest, res) => {
    const key = readIdempotencyKey(req);
    if (!key) { res.status(400).json({ error: 'Chave de idempotência inválida.' }); return; }
    try { res.json(await purchaseMyPlantItem(req.userId!, String(req.params.key), key, category === 'species' ? 'species' : 'cosmetic')); }
    catch (error) { sendError(res, error, 'Não foi possível adquirir o item.'); }
  });
}
plantRouter.post('/:id/activate', async (req: AuthRequest, res) => {
  const key = readIdempotencyKey(req);
  const revision = req.body?.active_revision;
  if (!key || !UUID_PATTERN.test(String(req.params.id)) || !Number.isSafeInteger(revision) || revision < 0) {
    res.status(400).json({ error: 'Solicitação de ativação inválida.' }); return;
  }
  try { res.json(await activateMyPlantSpecies(req.userId!, String(req.params.id), revision, key)); }
  catch (error) { sendError(res, error, 'Não foi possível ativar a árvore.'); }
});

plantRouter.get('/home', async (req: AuthRequest, res) => {
  try {
    res.json(await getMyPlantHome(req.userId!));
  } catch (error) {
    console.error('GET /api/plant/home error:', error);
    sendError(res, error, 'Erro ao carregar sua planta.');
  }
});

plantRouter.get('/collection', async (req: AuthRequest, res) => {
  try { res.json(await getMyPlantCollection(req.userId!)); }
  catch (error) { sendError(res, error, 'Erro ao carregar a colecao.'); }
});

plantRouter.patch('/:id/name', async (req: AuthRequest, res) => {
  try { res.json(await renameMyPlant(req.userId!, String(req.params.id), req.body?.name)); }
  catch (error) { sendError(res, error, 'Erro ao renomear sua planta.'); }
});

plantRouter.get('/settings', async (req: AuthRequest, res) => {
  try { res.json(await getMyPlantSettings(req.userId!)); }
  catch (error) { sendError(res, error, 'Erro ao carregar as preferencias da planta.'); }
});

plantRouter.get('/phrase-slots', async (req: AuthRequest, res) => {
  try { res.json(await getMyPlantPhraseSlotCatalog(req.userId!)); }
  catch (error) { sendError(res, error, 'Erro ao carregar os espaços de frases.'); }
});

plantRouter.post('/phrase-slots/purchase', async (req: AuthRequest, res) => {
  const idempotencyKey = readIdempotencyKey(req);
  if (!idempotencyKey) {
    res.status(400).json({ error: 'Chave de idempotência inválida.' });
    return;
  }
  try { res.json(await purchaseMyPlantPhraseSlot(req.userId!, idempotencyKey)); }
  catch (error) { sendError(res, error, 'Erro ao liberar espaço para frases.'); }
});

plantRouter.patch('/settings', async (req: AuthRequest, res) => {
  try { res.json(await updateMyPlantSettings(req.userId!, req.body)); }
  catch (error) { sendError(res, error, 'Erro ao salvar as preferencias da planta.'); }
});

plantRouter.post('/reward/claim', async (req: AuthRequest, res) => {
  const idempotencyKey = readIdempotencyKey(req);
  const day = Number(req.body?.day);
  if (!idempotencyKey || !Number.isInteger(day) || day < 1 || day > 30) {
    res.status(400).json({ error: 'Recompensa ou chave de idempotencia invalida.' });
    return;
  }
  const plantId = req.body?.plant_id;
  if (plantId !== undefined && (typeof plantId !== 'string' || !UUID_PATTERN.test(plantId))) { res.status(400).json({ error: 'Árvore inválida.' }); return; }
  try { res.json(await claimMyPlantGrowthReward(req.userId!, day, idempotencyKey, plantId)); }
  catch (error) { sendError(res, error, 'Erro ao coletar a recompensa.'); }
});

plantRouter.post('/gifts/:id/claim', async (req: AuthRequest, res) => {
  const idempotencyKey = readIdempotencyKey(req);
  const giftId = String(req.params.id);
  if (!idempotencyKey || !UUID_PATTERN.test(giftId)) {
    res.status(400).json({ error: 'Presente ou chave de idempotencia invalida.' });
    return;
  }
  try { res.json(await claimMyPlantGift(req.userId!, giftId, idempotencyKey)); }
  catch (error) { sendError(res, error, 'Erro ao abrir o presente.'); }
});

plantRouter.post('/water', async (req: AuthRequest, res) => {
  const idempotencyKey = readIdempotencyKey(req);
  if (!idempotencyKey) {
    res.status(400).json({ error: 'Chave de idempotência inválida.' });
    return;
  }
  try {
    res.json(await waterMyPlant(req.userId!, Number(req.body?.amount_ml), idempotencyKey, readActiveTarget(req)));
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
    res.json(await claimMyPlantPassive(req.userId!, idempotencyKey, readActiveTarget(req)));
  } catch (error) {
    console.error('POST /api/plant/passive/claim error:', error);
    sendError(res, error, 'Erro ao coletar as Folhas.');
  }
});

plantRouter.post('/passive/harvest', async (req: AuthRequest, res) => {
  const idempotencyKey = readIdempotencyKey(req);
  const leafIds = readPendingLeafIds(req);
  if (!idempotencyKey || !leafIds) {
    res.status(400).json({ error: 'Selecao de Folhas ou chave de idempotencia invalida.' });
    return;
  }
  try {
    res.json(await harvestMyPlantLeaves(req.userId!, leafIds, idempotencyKey, readActiveTarget(req)));
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('pending_leaf_unavailable') || message.includes('pending_leaf_changed')) {
      res.status(409).json({ error: 'Algumas Folhas ja foram colhidas. Atualize o jardim e tente novamente.' });
      return;
    }
    console.error('POST /api/plant/passive/harvest error:', error);
    sendError(res, error, 'Erro ao colher as Folhas selecionadas.');
  }
});

plantRouter.post('/boost/rewarded', async (_req: AuthRequest, res) => {
  res.status(503).json({ error: 'Anúncios recompensados estarão disponíveis em breve.', code: 'rewarded_ads_unavailable' });
});

plantRouter.post('/boost/:action', async (req: AuthRequest, res) => {
  const idempotencyKey = readIdempotencyKey(req);
  const action = req.params.action;
  if (!idempotencyKey || (action !== 'free' && action !== 'butterfly')) {
    res.status(400).json({ error: 'Boost ou chave de idempotencia invalida.' });
    return;
  }
  try {
    res.json(await activateMyPlantBoost(req.userId!, action, idempotencyKey, readActiveTarget(req)));
  } catch (error) {
    console.error('POST /api/plant/boost error:', error);
    sendError(res, error, 'Nao foi possivel ativar o boost.');
  }
});
