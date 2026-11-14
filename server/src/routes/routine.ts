import { Router, type Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import {
  archiveRoutineBlock,
  listRoutineAwardedDays,
  listRoutineBlocks,
  listRoutineLogs,
  logRoutineBlock,
  upsertRoutineBlock,
} from '../services/routine.js';

export const routineRouter = Router();
routineRouter.use(requireAuth);

function fail(res: Response, label: string, error: unknown) {
  const status =
    error && typeof error === 'object' && 'status' in error ? Number((error as { status?: number }).status) || 500 : 500;
  if (status >= 500) console.error(`${label} error:`, error);
  res.status(status).json({ error: status >= 500 ? 'Não foi possível salvar a rotina.' : (error as Error).message });
}

routineRouter.get('/blocks', async (req: AuthRequest, res) => {
  try {
    res.json({ items: await listRoutineBlocks(req.userId!) });
  } catch (error) {
    fail(res, 'GET /api/routine/blocks', error);
  }
});

routineRouter.put('/blocks/:id', async (req: AuthRequest, res) => {
  try {
    res.json(await upsertRoutineBlock(req.userId!, { ...req.body, id: req.params.id }));
  } catch (error) {
    fail(res, 'PUT /api/routine/blocks/:id', error);
  }
});

routineRouter.delete('/blocks/:id', async (req: AuthRequest, res) => {
  try {
    await archiveRoutineBlock(req.userId!, String(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    fail(res, 'DELETE /api/routine/blocks/:id', error);
  }
});

routineRouter.get('/logs', async (req: AuthRequest, res) => {
  try {
    const from = String(req.query.from ?? '');
    const to = String(req.query.to ?? '');
    const [items, awarded_days] = await Promise.all([
      listRoutineLogs(req.userId!, from, to),
      listRoutineAwardedDays(req.userId!, from, to),
    ]);
    res.json({ items, awarded_days });
  } catch (error) {
    fail(res, 'GET /api/routine/logs', error);
  }
});

routineRouter.post('/blocks/:id/log', async (req: AuthRequest, res) => {
  try {
    res.json(await logRoutineBlock(req.userId!, String(req.params.id), req.body ?? {}));
  } catch (error) {
    fail(res, 'POST /api/routine/blocks/:id/log', error);
  }
});
