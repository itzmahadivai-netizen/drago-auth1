import crypto from 'node:crypto';
import { Hono } from 'hono';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import {
  announcements,
  apiCredentials,
  apiLogs,
  applications,
  appSessions,
  appVariables,
  devices,
  licenses,
  usedNonces,
  users,
} from '../db/schema.js';
import { getClientIp } from '../middleware/auth.js';
import {
  generateRandomHex,
  hashPassword,
  sha256Hex,
  timingSafeEqualHex,
  verifyDummyPassword,
  verifyPassword,
} from '../services/crypto.js';
import { consumeRateLimit, isIpBlocked, recordSecurityEvent } from '../services/rateLimit.js';

const ephemeralEd25519 = crypto.generateKeyPairSync('ed25519');

function signEd25519(payload: unknown): string {
  const rawPrivate = process.env.ED25519_PRIVATE_KEY?.trim();
  const keyObj = rawPrivate
    ? crypto.createPrivateKey(
        rawPrivate.includes('BEGIN')
          ? rawPrivate
          : Buffer.from(rawPrivate, 'base64').toString('utf8')
      )
    : ephemeralEd25519.privateKey;
  const data = Buffer.from(JSON.stringify(payload), 'utf8');
  return crypto.sign(null, data, keyObj).toString('base64');
}

export function getEd25519PublicKeyPem(): string {
  const rawPub = process.env.ED25519_PUBLIC_KEY?.trim();
  if (rawPub) {
    return rawPub.includes('BEGIN')
      ? rawPub
      : Buffer.from(rawPub, 'base64').toString('utf8');
  }
  return ephemeralEd25519.publicKey.export({ type: 'spki', format: 'pem' }).toString();
}

async function logApiCall(input: {
  appId: string | null;
  appName: string;
  endpoint: string;
  statusCode: number;
  startMs: number;
  ipAddress: string;
  outcome: 'verified' | 'rejected' | 'rate_limited';
}) {
  const db = await getDb();
  await db.insert(apiLogs).values({
    appId: input.appId,
    appName: input.appName,
    endpoint: input.endpoint,
    method: 'POST',
    statusCode: input.statusCode,
    latencyMs: Math.max(1, Date.now() - input.startMs),
    ipAddress: input.ipAddress,
    outcome: input.outcome,
  });
}

async function verifySessionAndReplay(input: {
  sessionId: string;
  timestamp: number;
  nonce: string;
  signature: string;
  bodyString: string;
  ipAddress: string;
}) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - input.timestamp) > 30) {
    return { ok: false as const, error: 'Request timestamp outside 30s skew window.' };
  }

  const db = await getDb();
  const [session] = await db
    .select()
    .from(appSessions)
    .where(eq(appSessions.id, input.sessionId))
    .limit(1);

  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    return { ok: false as const, error: 'SDK session invalid or expired.' };
  }

  // Replay nonce check
  const existingNonce = await db
    .select()
    .from(usedNonces)
    .where(eq(usedNonces.nonce, input.nonce))
    .limit(1);
  if (existingNonce.length > 0) {
    await recordSecurityEvent({
      type: 'Nonce Replay Attempt',
      severity: 'critical',
      sourceIp: input.ipAddress,
      actor: input.sessionId,
      detail: `Reused nonce ${input.nonce}`,
      mitigated: true,
    });
    return { ok: false as const, error: 'Replay nonce rejected.' };
  }

  const expectedSig = crypto
    .createHmac('sha256', session.sessionKeyEncrypted)
    .update(`${input.timestamp}.${input.nonce}.${input.bodyString}`)
    .digest('hex');

  if (!timingSafeEqualHex(expectedSig, input.signature)) {
    return { ok: false as const, error: 'Invalid request HMAC signature.' };
  }

  await db.insert(usedNonces).values({
    nonce: input.nonce,
    expiresAt: new Date(Date.now() + 120 * 1000),
  });

  return { ok: true as const, session };
}

export const v1Routes = new Hono();

v1Routes.get('/public-key', (c) => {
  return c.json({ publicKeyPem: getEd25519PublicKeyPem() });
});

v1Routes.post('/init', async (c) => {
  const startMs = Date.now();
  const ip = getClientIp(c);
  const blocked = await isIpBlocked(ip);
  if (blocked.blocked) {
    return c.json({ error: 'IP blocked.' }, 403);
  }
  const rl = await consumeRateLimit(`v1:init:${ip}`, 60, 60);
  if (!rl.allowed) {
    return c.json({ error: 'Rate limit exceeded.' }, 429);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      appId: z.string().min(4),
      appSecret: z.string().min(8).optional(),
      name: z.string().trim().min(1).optional(),
      version: z.string().trim().min(1).optional(),
    })
    .safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'appId is required.' }, 400);
  }

  const db = await getDb();
  const [app] = await db
    .select()
    .from(applications)
    .where(eq(applications.appId, parsed.data.appId))
    .limit(1);

  if (!app || !app.enabled) {
    await logApiCall({
      appId: app?.id ?? null,
      appName: app?.name ?? parsed.data.appId,
      endpoint: '/api/v1/init',
      statusCode: 403,
      startMs,
      ipAddress: ip,
      outcome: 'rejected',
    });
    return c.json({ error: 'Application unavailable or disabled.' }, 403);
  }

  if (parsed.data.name && parsed.data.name !== app.name) {
    await logApiCall({
      appId: app.id,
      appName: app.name,
      endpoint: '/api/v1/init',
      statusCode: 403,
      startMs,
      ipAddress: ip,
      outcome: 'rejected',
    });
    return c.json({ error: 'Application name mismatch.' }, 403);
  }

  if (parsed.data.appSecret) {
    const candidateHash = sha256Hex(parsed.data.appSecret);
    const creds = await db
      .select({ secretHash: apiCredentials.secretHash })
      .from(apiCredentials)
      .where(eq(apiCredentials.appId, app.id));
    const matched = creds.some((cr) => timingSafeEqualHex(cr.secretHash, candidateHash));
    if (!matched) {
      await logApiCall({
        appId: app.id,
        appName: app.name,
        endpoint: '/api/v1/init',
        statusCode: 401,
        startMs,
        ipAddress: ip,
        outcome: 'rejected',
      });
      return c.json({ error: 'Invalid application secret.' }, 401);
    }
  }

  const rawSessionKey = generateRandomHex(32);
  const [session] = await db
    .insert(appSessions)
    .values({
      appId: app.id,
      sessionKeyHash: sha256Hex(rawSessionKey),
      sessionKeyEncrypted: rawSessionKey,
      ipAddress: ip,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    })
    .returning();

  const payload = {
    success: true,
    sessionId: session.id,
    sessionKey: rawSessionKey,
    appVersion: app.version,
    hwidLock: app.hwidLock,
    expiresAt: session.expiresAt.toISOString(),
  };

  await logApiCall({
    appId: app.id,
    appName: app.name,
    endpoint: '/api/v1/init',
    statusCode: 200,
    startMs,
    ipAddress: ip,
    outcome: 'verified',
  });

  return c.json({
    data: payload,
    signature: signEd25519(payload),
  });
});

v1Routes.post('/login', async (c) => {
  const startMs = Date.now();
  const ip = getClientIp(c);
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    sessionId: z.string().uuid(),
    timestamp: z.number().int(),
    nonce: z.string().min(8),
    signature: z.string().min(16),
    username: z.string().trim().min(1),
    password: z.string().min(1),
    hwid: z.string().min(4).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid request payload.' }, 400);

  const check = await verifySessionAndReplay({
    sessionId: parsed.data.sessionId,
    timestamp: parsed.data.timestamp,
    nonce: parsed.data.nonce,
    signature: parsed.data.signature,
    bodyString: `${parsed.data.username}:${parsed.data.hwid ?? ''}`,
    ipAddress: ip,
  });
  if (!check.ok) return c.json({ error: check.error }, 401);

  const db = await getDb();
  const [app] = await db
    .select()
    .from(applications)
    .where(eq(applications.id, check.session.appId))
    .limit(1);
  if (!app || !app.enabled) return c.json({ error: 'Application disabled.' }, 403);

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.usernameLower, parsed.data.username.toLowerCase()))
    .limit(1);

  if (!user) {
    await verifyDummyPassword(parsed.data.password);
    await logApiCall({
      appId: app.id,
      appName: app.name,
      endpoint: '/api/v1/login',
      statusCode: 401,
      startMs,
      ipAddress: ip,
      outcome: 'rejected',
    });
    return c.json({ error: 'Invalid username or password.' }, 401);
  }

  const ok = await verifyPassword(user.passwordHash, parsed.data.password);
  if (!ok || user.status !== 'active') {
    await logApiCall({
      appId: app.id,
      appName: app.name,
      endpoint: '/api/v1/login',
      statusCode: 401,
      startMs,
      ipAddress: ip,
      outcome: 'rejected',
    });
    return c.json({ error: 'Invalid username or password.' }, 401);
  }

  if (user.expiresAt && user.expiresAt <= new Date()) {
    return c.json({ error: 'User subscription has expired.' }, 403);
  }

  if (app.hwidLock && parsed.data.hwid) {
    const hwidHash = sha256Hex(parsed.data.hwid);
    const userDevices = await db
      .select()
      .from(devices)
      .where(and(eq(devices.userId, user.id), eq(devices.appId, app.id)));
    const matched = userDevices.find((d) => d.hwidHash === hwidHash);
    if (!matched) {
      if (userDevices.length >= app.maxDevices) {
        return c.json({ error: 'Hardware device limit reached for this account.' }, 403);
      }
      await db.insert(devices).values({
        appId: app.id,
        userId: user.id,
        hwidHash,
        label: parsed.data.hwid.slice(0, 24),
        ipAddress: ip,
        status: 'bound',
      });
    } else {
      await db
        .update(devices)
        .set({ lastSeenAt: new Date(), ipAddress: ip })
        .where(eq(devices.id, matched.id));
    }
  }

  await db
    .update(appSessions)
    .set({ userId: user.id })
    .where(eq(appSessions.id, check.session.id));

  const payload = {
    success: true,
    username: user.username,
    subscriptionLevel: user.subscriptionLevel,
    expiresAt: user.expiresAt ? user.expiresAt.toISOString() : null,
  };

  await logApiCall({
    appId: app.id,
    appName: app.name,
    endpoint: '/api/v1/login',
    statusCode: 200,
    startMs,
    ipAddress: ip,
    outcome: 'verified',
  });

  return c.json({ data: payload, signature: signEd25519(payload) });
});

v1Routes.post('/license', async (c) => {
  const startMs = Date.now();
  const ip = getClientIp(c);
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    sessionId: z.string().uuid(),
    timestamp: z.number().int(),
    nonce: z.string().min(8),
    signature: z.string().min(16),
    key: z.string().min(8),
    hwid: z.string().min(4).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid license payload.' }, 400);

  const check = await verifySessionAndReplay({
    sessionId: parsed.data.sessionId,
    timestamp: parsed.data.timestamp,
    nonce: parsed.data.nonce,
    signature: parsed.data.signature,
    bodyString: `${parsed.data.key}:${parsed.data.hwid ?? ''}`,
    ipAddress: ip,
  });
  if (!check.ok) return c.json({ error: check.error }, 401);

  const db = await getDb();
  const [app] = await db
    .select()
    .from(applications)
    .where(eq(applications.id, check.session.appId))
    .limit(1);
  if (!app || !app.enabled) return c.json({ error: 'Application disabled.' }, 403);

  const [lic] = await db
    .select()
    .from(licenses)
    .where(and(eq(licenses.appId, app.id), eq(licenses.keyHash, sha256Hex(parsed.data.key))))
    .limit(1);

  if (!lic || ['banned', 'revoked', 'suspended', 'expired'].includes(lic.status)) {
    await logApiCall({
      appId: app.id,
      appName: app.name,
      endpoint: '/api/v1/license',
      statusCode: 403,
      startMs,
      ipAddress: ip,
      outcome: 'rejected',
    });
    return c.json({ error: `License unavailable (${lic?.status ?? 'invalid'}).` }, 403);
  }

  const now = new Date();
  let expiresAt = lic.expiresAt;
  if (lic.status === 'unused') {
    if (lic.type !== 'lifetime' && lic.durationSeconds && !expiresAt) {
      expiresAt = new Date(now.getTime() + lic.durationSeconds * 1000);
    }
    await db
      .update(licenses)
      .set({
        status: 'active',
        activatedAt: now,
        expiresAt,
        updatedAt: now,
      })
      .where(eq(licenses.id, lic.id));
  } else if (expiresAt && expiresAt <= now) {
    await db
      .update(licenses)
      .set({ status: 'expired', updatedAt: now })
      .where(eq(licenses.id, lic.id));
    return c.json({ error: 'License has expired.' }, 403);
  }

  if (app.hwidLock && parsed.data.hwid) {
    const hwidHash = sha256Hex(parsed.data.hwid);
    const licDevices = await db
      .select()
      .from(devices)
      .where(eq(devices.licenseId, lic.id));
    const matched = licDevices.find((d) => d.hwidHash === hwidHash);
    if (!matched) {
      if (licDevices.length >= lic.maxDevices) {
        return c.json({ error: 'Device seat limit exceeded for this license.' }, 403);
      }
      await db.insert(devices).values({
        appId: app.id,
        licenseId: lic.id,
        userId: lic.userId,
        hwidHash,
        label: parsed.data.hwid.slice(0, 24),
        ipAddress: ip,
        status: 'bound',
      });
    }
  }

  const payload = {
    verified: true,
    type: lic.type,
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
  };

  await logApiCall({
    appId: app.id,
    appName: app.name,
    endpoint: '/api/v1/license',
    statusCode: 200,
    startMs,
    ipAddress: ip,
    outcome: 'verified',
  });

  return c.json({ data: payload, signature: signEd25519(payload) });
});

v1Routes.post('/announcements', async (c) => {
  const db = await getDb();
  const rows = await db
    .select()
    .from(announcements)
    .orderBy(desc(announcements.createdAt))
    .limit(10);
  const payload = { announcements: rows };
  return c.json({ data: payload, signature: signEd25519(payload) });
});

v1Routes.post('/var', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({ sessionId: z.string().uuid(), key: z.string().min(1) })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid variable lookup.' }, 400);

  const db = await getDb();
  const [session] = await db
    .select()
    .from(appSessions)
    .where(eq(appSessions.id, parsed.data.sessionId))
    .limit(1);
  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    return c.json({ error: 'Session invalid.' }, 401);
  }

  const [variable] = await db
    .select()
    .from(appVariables)
    .where(
      and(
        eq(appVariables.appId, session.appId),
        eq(appVariables.key, parsed.data.key)
      )
    )
    .limit(1);

  if (!variable) return c.json({ error: 'Variable not found.' }, 404);
  const payload = { key: variable.key, value: variable.value };
  return c.json({ data: payload, signature: signEd25519(payload) });
});

v1Routes.post('/register', async (c) => {
  const ip = getClientIp(c);
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      sessionId: z.string().uuid(),
      username: z.string().trim().min(1),
      password: z.string().min(1),
      licenseKey: z.string().min(8),
      hwid: z.string().min(4).optional(),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid registration input.' }, 400);

  const db = await getDb();
  const [session] = await db
    .select()
    .from(appSessions)
    .where(eq(appSessions.id, parsed.data.sessionId))
    .limit(1);
  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    return c.json({ error: 'Invalid SDK session.' }, 401);
  }

  const [lic] = await db
    .select()
    .from(licenses)
    .where(
      and(
        eq(licenses.appId, session.appId),
        eq(licenses.keyHash, sha256Hex(parsed.data.licenseKey))
      )
    )
    .limit(1);

  if (!lic || lic.status !== 'unused') {
    return c.json({ error: 'License key is invalid or already claimed.' }, 403);
  }

  const existingUser = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.usernameLower, parsed.data.username.toLowerCase()))
    .limit(1);
  if (existingUser.length > 0) {
    return c.json({ error: 'Username is already taken.' }, 409);
  }

  const now = new Date();
  const expiresAt =
    lic.type === 'lifetime'
      ? null
      : lic.expiresAt ??
        (lic.durationSeconds
          ? new Date(now.getTime() + lic.durationSeconds * 1000)
          : null);

  const [createdUser] = await db
    .insert(users)
    .values({
      username: parsed.data.username,
      usernameLower: parsed.data.username.toLowerCase(),
      passwordHash: await hashPassword(parsed.data.password),
      role: 'USER',
      status: 'active',
      appId: session.appId,
      expiresAt,
    })
    .returning();

  await db
    .update(licenses)
    .set({
      status: 'active',
      userId: createdUser.id,
      activatedAt: now,
      expiresAt,
      updatedAt: now,
    })
    .where(eq(licenses.id, lic.id));

  if (parsed.data.hwid) {
    await db.insert(devices).values({
      appId: session.appId,
      userId: createdUser.id,
      licenseId: lic.id,
      hwidHash: sha256Hex(parsed.data.hwid),
      label: parsed.data.hwid.slice(0, 24),
      ipAddress: ip,
      status: 'bound',
    });
  }

  const payload = {
    success: true,
    username: createdUser.username,
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
  };
  return c.json({ data: payload, signature: signEd25519(payload) }, 201);
});

v1Routes.post('/logout', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ sessionId: z.string().uuid() }).safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid sessionId.' }, 400);

  const db = await getDb();
  await db
    .update(appSessions)
    .set({ revokedAt: new Date() })
    .where(eq(appSessions.id, parsed.data.sessionId));
  return c.json({ ok: true });
});
