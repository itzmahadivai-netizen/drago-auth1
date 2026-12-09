import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { checkDbConnectivity } from './db/client.js';
import { ensureOwnerFromEnv } from './db/bootstrap.js';
import { authRoutes } from './routes/auth.js';
import { adminRoutes } from './routes/admin.js';
import { v1Routes } from './routes/v1.js';

export const app = new Hono().basePath('/api');

// Seed the environment-configured owner once per serverless cold start.
let bootPromise: Promise<unknown> | null = null;

async function bootOwner(): Promise<unknown> {
  if (!bootPromise) {
    bootPromise = ensureOwnerFromEnv().catch((error: unknown) => {
      console.error('[DRAGO OWNER SEED FAILED]', error);
      bootPromise = null; // Allow a later request to retry after configuration is fixed.
      throw error;
    });
  }
  return bootPromise;
}

app.use('*', async (c, next) => {
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Keep health checks independent from owner seeding.
  if (!c.req.path.endsWith('/health')) {
    try {
      const result = await bootOwner();
      console.info('[DRAGO OWNER SEED RESULT]', result);
    } catch {
      return c.json(
        { error: 'Owner initialization failed. Check Vercel Runtime Logs.' },
        500
      );
    }
  }

  await next();
});

app.use(
  '*',
  cors({
    origin: (origin) => {
      const allowed = process.env.CORS_ALLOWED_ORIGINS?.split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      if (!allowed || allowed.length === 0) return origin || '*';
      return origin && allowed.includes(origin) ? origin : allowed[0];
    },
    credentials: true,
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

app.get('/health', async (c) => {
  try {
    const db = await checkDbConnectivity();
    return c.json({
      status: 'ok',
      db: db.ok,
      driver: db.driver,
      latencyMs: db.latencyMs,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[DRAGO DB HEALTH FAILED]', error);
    return c.json(
      {
        status: 'error',
        db: false,
        error: error instanceof Error ? error.message : 'Unknown database error',
      },
      500
    );
  }
});

app.route('/auth', authRoutes);
app.route('/admin', adminRoutes);
app.route('/v1', v1Routes);

app.notFound((c) => c.json({ error: 'API route not found.' }, 404));

app.onError((error, c) => {
  console.error('[DRAGO API ERROR]', error);
  return c.json({ error: 'Internal server error.' }, 500);
});
