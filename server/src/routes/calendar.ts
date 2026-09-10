import { Router } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import {
  convertGoogleSuggestion,
  createGoogleAuthorization,
  disconnectGoogleCalendar,
  dismissGoogleSuggestion,
  finishGoogleAuthorization,
  googleCalendarStatus,
  GoogleReconnectRequiredError,
  listGoogleCalendars,
  listGoogleSuggestions,
  selectGoogleCalendar,
  syncGoogleCalendar,
  syncGoogleCalendarIfStale,
  updateGoogleCalendarPreferences,
} from '../services/google-calendar.js';

export const calendarRouter = Router();

function appUrl(): string {
  return (process.env.PUBLIC_APP_URL?.trim() || 'https://evolyn-core-quest.vercel.app').replace(/\/$/, '');
}

calendarRouter.get('/google/callback', async (req, res) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const denied = typeof req.query.error === 'string';
  if (denied) {
    res.redirect(`${appUrl()}/configuracoes?calendar=cancelled#integracoes`);
    return;
  }
  try {
    await finishGoogleAuthorization(code, state);
    res.redirect(`${appUrl()}/configuracoes?calendar=connected#integracoes`);
  } catch (error) {
    console.error('GET /api/calendar/google/callback error:', error);
    res.redirect(`${appUrl()}/configuracoes?calendar=error#integracoes`);
  }
});

calendarRouter.use(requireAuth);

calendarRouter.get('/google/status', async (req: AuthRequest, res) => {
  try {
    res.json(await googleCalendarStatus(req.userId!));
  } catch (error) {
    console.error('GET /api/calendar/google/status error:', error);
    res.status(500).json({ error: 'Não foi possível consultar a integração.' });
  }
});

calendarRouter.post('/google/connect', async (req: AuthRequest, res) => {
  try {
    res.json({
      authorization_url: await createGoogleAuthorization(req.userId!),
    });
  } catch (error) {
    console.error('POST /api/calendar/google/connect error:', error);
    res.status(503).json({ error: 'Google Agenda indisponível neste ambiente.' });
  }
});

calendarRouter.get('/google/calendars', async (req: AuthRequest, res) => {
  try {
    res.json(await listGoogleCalendars(req.userId!));
  } catch (error) {
    console.error('GET /api/calendar/google/calendars error:', error);
    res.status(502).json({ error: 'Não foi possível listar suas agendas.' });
  }
});

calendarRouter.put('/google/calendar', async (req: AuthRequest, res) => {
  try {
    const calendarId = typeof req.body?.calendar_id === 'string' ? req.body.calendar_id.trim() : '';
    if (!calendarId || calendarId.length > 1024) {
      res.status(400).json({ error: 'Escolha uma agenda.' });
      return;
    }
    res.json(await selectGoogleCalendar(req.userId!, calendarId));
  } catch (error) {
    console.error('PUT /api/calendar/google/calendar error:', error);
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Agenda inválida.',
    });
  }
});

calendarRouter.put('/google/preferences', async (req: AuthRequest, res) => {
  try {
    const raw = req.body ?? {};
    res.json(
      await updateGoogleCalendarPreferences(req.userId!, {
        auto_sync: raw.auto_sync === true,
        activities: raw.activities === true,
        routines: raw.routines === true,
        workout: raw.workout === true,
        reminders: raw.reminders === true,
      }),
    );
  } catch (error) {
    console.error('PUT /api/calendar/google/preferences error:', error);
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Preferências inválidas.',
    });
  }
});

calendarRouter.post('/google/sync', async (req: AuthRequest, res) => {
  try {
    res.json(await syncGoogleCalendar(req.userId!));
  } catch (error) {
    console.error('POST /api/calendar/google/sync error:', error);
    const reconnect = error instanceof GoogleReconnectRequiredError;
    res.status(reconnect ? 401 : 502).json({
      code: reconnect ? error.code : undefined,
      error: error instanceof Error ? error.message : 'Falha na sincronização.',
    });
  }
});

calendarRouter.post('/google/sync-if-stale', async (req: AuthRequest, res) => {
  try {
    res.json(await syncGoogleCalendarIfStale(req.userId!));
  } catch (error) {
    console.error('POST /api/calendar/google/sync-if-stale error:', error);
    const reconnect = error instanceof GoogleReconnectRequiredError;
    res.status(reconnect ? 401 : 502).json({
      code: reconnect ? error.code : undefined,
      error: error instanceof Error ? error.message : 'Falha na sincronização automática.',
    });
  }
});

calendarRouter.get('/google/suggestions', async (req: AuthRequest, res) => {
  try {
    res.json(await listGoogleSuggestions(req.userId!));
  } catch (error) {
    console.error('GET /api/calendar/google/suggestions error:', error);
    res.status(500).json({ error: 'Não foi possível carregar as sugestões.' });
  }
});

calendarRouter.post('/google/suggestions/:id/dismiss', async (req: AuthRequest, res) => {
  try {
    await dismissGoogleSuggestion(req.userId!, String(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/calendar/google/suggestions/:id/dismiss error:', error);
    res.status(404).json({ error: 'Sugestão não encontrada.' });
  }
});

calendarRouter.post('/google/suggestions/:id/convert', async (req: AuthRequest, res) => {
  try {
    if (!['activity', 'routine', 'reminder'].includes(req.body?.type)) {
      res.status(400).json({ error: 'Escolha atividade, rotina ou lembrete.' });
      return;
    }
    const target = req.body.type as 'activity' | 'routine' | 'reminder';
    res.status(201).json(await convertGoogleSuggestion(req.userId!, String(req.params.id), target));
  } catch (error) {
    console.error('POST /api/calendar/google/suggestions/:id/convert error:', error);
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Não foi possível converter.',
    });
  }
});

calendarRouter.delete('/google', async (req: AuthRequest, res) => {
  try {
    await disconnectGoogleCalendar(req.userId!);
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/calendar/google error:', error);
    res.status(500).json({ error: 'Não foi possível desconectar a conta.' });
  }
});
