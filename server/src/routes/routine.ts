import { createHash } from 'node:crypto';
import { Router, type Response } from 'express';
import { requireAuth, verifyRoutineActionToken, type AuthRequest } from '../middleware/auth.js';
import {
  archiveRoutineBlock,
  listRoutineAwardedDays,
  listRoutineBlocks,
  listRoutineLogs,
  logRoutineBlock,
  upsertRoutineBlock,
} from '../services/routine.js';

export const routineRouter = Router();

/** op_id estável por token: tocar duas vezes em "Concluir" não conta duas vezes. */
function opIdFromToken(token: string): string {
  const hex = createHash('sha256').update(token).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * "Concluir" na notificação do PWA: o service worker não tem a sessão, então usa o token
 * de uso restrito que veio no próprio aviso (um bloco, um dia, 36 h).
 */
routineRouter.post('/notification-done', async (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token : '';
  let claims;
  try {
    claims = verifyRoutineActionToken(token);
  } catch {
    res.status(401).json({ error: 'Aviso expirado. Abra o app para concluir.' });
    return;
  }
  try {
    const result = await logRoutineBlock(claims.userId, claims.blockId, {
      op_id: opIdFromToken(token),
      day_key: claims.dayKey,
      status: 'done',
    });
    res.json({ ok: true, day_complete: result.day_complete, xp: result.xp_ganho });
  } catch (error) {
    fail(res, 'POST /api/routine/notification-done', error);
  }
});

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
