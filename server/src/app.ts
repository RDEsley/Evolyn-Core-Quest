import cors from 'cors';
import express from 'express';
import { connectDB, probeDatabase } from './db.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { cosmeticsRouter } from './routes/cosmetics.js';
import { shopRouter } from './routes/shop.js';
import { storeRouter } from './routes/store.js';
import { shareRouter } from './routes/share.js';
import { exercisesRouter } from './routes/exercises.js';
import { leaderboardRouter } from './routes/leaderboard.js';
import { notificationsRouter } from './routes/notifications.js';
import { pushRouter } from './routes/push.js';
import { cronRouter } from './routes/cron.js';
import { avatarsRouter } from './routes/avatars.js';
import { routineRouter } from './routes/routine.js';
import { homeRouter, rewardsRouter } from './routes/rewards.js';
import { socialRouter } from './routes/social.js';
import { presetsRouter } from './routes/presets.js';
import { usersRouter } from './routes/users.js';
import { workoutsRouter } from './routes/workouts.js';
import { activitiesRouter, activityLogsRouter, routinesRouter } from './routes/activities.js';
import { dayRouter, insightsRouter } from './routes/day.js';
import { questsRouter } from './routes/quests.js';
import { nutritionRouter } from './routes/nutrition.js';
import { dailyGiftRouter } from './routes/daily-gift.js';
import { calendarRouter } from './routes/calendar.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    // API responses are JSON; the SPA is served separately by Vercel.
    res.setHeader('Content-Security-Policy', "default-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  const configuredOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const allowedOrigins = new Set([
    'https://evolyn-core-quest.vercel.app',
    'http://localhost:5173',
    'http://localhost',
    'capacitor://localhost',
    ...configuredOrigins,
  ]);

  app.use(
    cors({
      credentials: false,
      methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'],
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const isProjectPreview = /^https:\/\/evolyn-core-quest(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(
          origin,
        );
        callback(null, allowedOrigins.has(origin) || isProjectPreview);
      },
    }),
  );
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', async (_req, res) => {
    let connected = false;
    try {
      connected = (await probeDatabase()).status === 'connected';
    } catch {
      // Health never exposes raw dependency errors or configuration.
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(connected ? 200 : 503).json({
      status: connected ? 'ok' : 'degraded',
      database: connected ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  });

  app.use(async (_req, res, next) => {
    try {
      await connectDB();
      next();
    } catch (error) {
      console.error('Database connection error:', error);
      res.status(503).json({ error: 'Banco de dados indisponível.' });
    }
  });

  app.use(shareRouter);
  app.use('/api/avatars', avatarsRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/cosmetics', cosmeticsRouter);
  app.use('/api/shop', shopRouter);
  app.use('/api/store', storeRouter);
  app.use('/api/exercises', exercisesRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/workouts', workoutsRouter);
  app.use('/api/activities', activitiesRouter);
  app.use('/api/activity-logs', activityLogsRouter);
  app.use('/api/routines', routinesRouter);
  app.use('/api/day', dayRouter);
  app.use('/api/insights', insightsRouter);
  app.use('/api/presets', presetsRouter);
  app.use('/api/leaderboard', leaderboardRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/push', pushRouter);
  app.use('/api/cron', cronRouter);
  app.use('/api/quests', questsRouter);
  app.use('/api/nutrition', nutritionRouter);
  app.use('/api/daily-gift', dailyGiftRouter);
  app.use('/api/calendar', calendarRouter);
  app.use('/api/routine', routineRouter);
  app.use('/api/rewards', rewardsRouter);
  app.use('/api/home', homeRouter);
  app.use('/api/social', socialRouter);
  app.use('/api/admin', adminRouter);

  return app;
}
