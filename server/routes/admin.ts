import crypto from 'node:crypto';
import { Hono } from 'hono';
import { desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { ALL_ADMIN_PERMISSIONS } from '../db/bootstrap.js';
import {
  announcements,
  apiCredentials,
  apiLogs,
  applications,
  appVariables,
  auditLogs,
  devices,
  ipRules,
  licenses,
  securityEvents,
  sessions,
  settings,
  subscriptionPlans,
  users,
} from '../db/schema.js';
import {
  getClientIp,
  requireAuth,
  requirePermission,
  requireRole,
  writeAuditLog,
  type AuthEnv,
} from '../middleware/auth.js';
import {
  decryptAppSecret,
  generateAppSecret,
  generateLicenseKeyString,
  hashPassword,
  resolveExpiryFromDuration,
  type DurationInput,
} from '../services/crypto.js';
import { getEd25519PublicKeyPem } from './v1.js';
import { emailSchema, passwordSchema, usernameSchema } from '../../src/lib/validation.js';
import type { LicenseStatus, LicenseType } from '../../src/types/index.js';

const durationSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('lifetime') }),
  z.object({ mode: z.literal('hours'), amount: z.number().int().min(1).max(87600) }),
  z.object({ mode: z.literal('days'), amount: z.number().int().min(1).max(36500) }),
  z.object({ mode: z.literal('months'), amount: z.number().int().min(1).max(1200) }),
  z.object({ mode: z.literal('years'), amount: z.number().int().min(1).max(100) }),
  z.object({
    mode: z.literal('custom'),
    years: z.number().int().min(0).max(100).optional(),
    days: z.number().int().min(0).max(3650).optional(),
    hours: z.number().int().min(0).max(8760).optional(),
    minutes: z.number().int().min(0).max(525600).optional(),
  }),
  z.object({ mode: z.literal('exact'), exactDateTime: z.string().min(10) }),
]);

export const adminRoutes = new Hono<AuthEnv>();

adminRoutes.use('*', requireAuth);

adminRoutes.get('/overview', requireRole('OWNER', 'ADMIN', 'MODERATOR'), async (c) => {
  const db = await getDb();

  const [allLicenses, allUsers, allApps, recentEvents, recentAudits, recentApi] =
    await Promise.all([
      db.select({ status: licenses.status }).from(licenses),
      db.select({ status: users.status }).from(users),
      db.select({ id: applications.id }).from(applications),
      db.select().from(securityEvents).orderBy(desc(securityEvents.createdAt)).limit(5),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(6),
      db.select().from(apiLogs).orderBy(desc(apiLogs.createdAt)).limit(500),
    ]);

  const statusCounts: Record<string, number> = {
    active: 0,
    unused: 0,
    expired: 0,
    suspended: 0,
    banned: 0,
    revoked: 0,
  };
  for (const lic of allLicenses) {
    statusCounts[lic.status] = (statusCounts[lic.status] || 0) + 1;
  }

  const now = Date.now();
  const dayMs = 86400 * 1000;
  const last24hLogs = recentApi.filter(
    (log) => now - new Date(log.createdAt).getTime() <= dayMs
  );
  const verifications24h = last24hLogs.filter((l) => l.outcome === 'verified').length;
  const blockedAttempts24h = last24hLogs.filter((l) => l.outcome !== 'verified').length;

  // Build real 7-day verification chart series from apiLogs
  const days: { day: string; dateStr: string; verified: number; rejected: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now - i * dayMs);
    days.push({
      day: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dateStr: d.toISOString().slice(0, 10),
      verified: 0,
      rejected: 0,
    });
  }
  for (const log of recentApi) {
    const ds = new Date(log.createdAt).toISOString().slice(0, 10);
    const bucket = days.find((d) => d.dateStr === ds);
    if (bucket) {
      if (log.outcome === 'verified') bucket.verified += 1;
      else bucket.rejected += 1;
    }
  }

  return c.json({
    metrics: {
      activeLicenses: statusCounts.active,
      totalLicenses: allLicenses.length,
      activeUsers: allUsers.filter((u) => u.status === 'active').length,
      totalUsers: allUsers.length,
      applicationsCount: allApps.length,
      verifications24h,
      blockedAttempts24h,
    },
    verificationSeries: days.map(({ day, verified, rejected }) => ({
      day,
      verified,
      rejected,
    })),
    licenseBreakdown: [
      { name: 'Active', value: statusCounts.active, color: '#E50924' },
      { name: 'Unused', value: statusCounts.unused, color: '#52525b' },
      { name: 'Expired', value: statusCounts.expired, color: '#3f3f46' },
      { name: 'Suspended', value: statusCounts.suspended, color: '#d97706' },
      { name: 'Banned', value: statusCounts.banned + statusCounts.revoked, color: '#7f1d1d' },
    ],
    recentSecurityEvents: recentEvents,
    recentAuditLogs: recentAudits,
    syncedAt: new Date().toISOString(),
  });
});

// Applications
adminRoutes.get('/applications', requireRole('OWNER', 'ADMIN', 'MODERATOR'), async (c) => {
  const db = await getDb();
  const [apps, licCounts, userCounts, creds] = await Promise.all([
    db.select().from(applications).orderBy(desc(applications.createdAt)),
    db
      .select({
        appId: licenses.appId,
        count: sql<number>`count(*)::int`,
      })
      .from(licenses)
      .groupBy(licenses.appId),
    db
      .select({
        appId: users.appId,
        count: sql<number>`count(*)::int`,
      })
      .from(users)
      .groupBy(users.appId),
    db.select().from(apiCredentials).orderBy(desc(apiCredentials.createdAt)),
  ]);

  const licMap = new Map(licCounts.map((r) => [r.appId, r.count]));
  const usrMap = new Map(userCounts.map((r) => [r.appId, r.count]));
  const credMap = new Map<string, string>();
  for (const cr of creds) {
    if (!credMap.has(cr.appId)) {
      credMap.set(cr.appId, cr.keyPrefix);
    }
  }

  return c.json({
    applications: apps.map((a) => ({
      ...a,
      activeLicenses: licMap.get(a.id) ?? 0,
      activeUsers: usrMap.get(a.id) ?? 0,
      credentialPrefix: credMap.get(a.id) ?? null,
    })),
  });
});

adminRoutes.post('/applications', requirePermission('apps.manage'), async (c) => {
  const authUser = c.get('authUser');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    name: z.string().trim().min(1).max(64),
    version: z.string().trim().min(1).max(32).default('1.0.0'),
    hwidLock: z.boolean().default(true),
    maxDevices: z.number().int().min(1).max(100).default(1),
    trialDays: z.number().int().min(0).max(365).default(0),
    updateUrl: z.string().trim().max(512).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid app details.' }, 400);
  }

  const db = await getDb();
  const publicAppId = `drg_live_${crypto.randomBytes(6).toString('hex')}`;
  const [created] = await db
    .insert(applications)
    .values({
      appId: publicAppId,
      name: parsed.data.name,
      version: parsed.data.version,
      hwidLock: parsed.data.hwidLock,
      maxDevices: parsed.data.maxDevices,
      trialDays: parsed.data.trialDays,
      updateUrl: parsed.data.updateUrl || null,
      enabled: true,
    })
    .returning();

  const generatedSecret = generateAppSecret();
  await db.insert(apiCredentials).values({
    appId: created.id,
    keyPrefix: generatedSecret.keyPrefix,
    secretHash: generatedSecret.hash,
    encryptedSecret: generatedSecret.encrypted,
  });

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'app.create',
    target: `${created.name} (${created.appId})`,
    ipAddress: getClientIp(c),
  });

  return c.json(
    {
      application: {
        ...created,
        credentialPrefix: generatedSecret.keyPrefix,
      },
      credentials: {
        id: created.id,
        name: created.name,
        appId: created.appId,
        appSecret: generatedSecret.plaintext,
        secretPrefix: generatedSecret.keyPrefix,
        version: created.version,
        publicKeyPem: getEd25519PublicKeyPem(),
      },
    },
    201
  );
});

adminRoutes.get('/applications/:id/credentials', requireRole('OWNER', 'ADMIN', 'MODERATOR'), async (c) => {
  const id = c.req.param('id') ?? '';
  const db = await getDb();
  const [app] = await db.select().from(applications).where(eq(applications.id, id)).limit(1);
  if (!app) return c.json({ error: 'Application not found.' }, 404);

  const [existingCred] = await db
    .select()
    .from(apiCredentials)
    .where(eq(apiCredentials.appId, app.id))
    .orderBy(desc(apiCredentials.createdAt))
    .limit(1);

  let appSecret = decryptAppSecret(existingCred?.encryptedSecret);
  let secretPrefix = existingCred?.keyPrefix ?? '';
  let createdAt = existingCred?.createdAt ?? app.createdAt;

  if (!appSecret) {
    const fresh = generateAppSecret();
    await db.delete(apiCredentials).where(eq(apiCredentials.appId, app.id));
    const [inserted] = await db
      .insert(apiCredentials)
      .values({
        appId: app.id,
        keyPrefix: fresh.keyPrefix,
        secretHash: fresh.hash,
        encryptedSecret: fresh.encrypted,
      })
      .returning();
    appSecret = fresh.plaintext;
    secretPrefix = fresh.keyPrefix;
    createdAt = inserted.createdAt;
  }

  return c.json({
    credentials: {
      id: app.id,
      name: app.name,
      appId: app.appId,
      appSecret,
      secretPrefix,
      version: app.version,
      publicKeyPem: getEd25519PublicKeyPem(),
      createdAt,
    },
  });
});

adminRoutes.post('/applications/:id/credentials/rotate', requirePermission('apps.manage'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const db = await getDb();
  const [app] = await db.select().from(applications).where(eq(applications.id, id)).limit(1);
  if (!app) return c.json({ error: 'Application not found.' }, 404);

  const fresh = generateAppSecret();
  await db.delete(apiCredentials).where(eq(apiCredentials.appId, app.id));
  const [inserted] = await db
    .insert(apiCredentials)
    .values({
      appId: app.id,
      keyPrefix: fresh.keyPrefix,
      secretHash: fresh.hash,
      encryptedSecret: fresh.encrypted,
    })
    .returning();

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'app.credentials_rotate',
    target: `${app.name} (${app.appId})`,
    ipAddress: getClientIp(c),
  });

  return c.json({
    credentials: {
      id: app.id,
      name: app.name,
      appId: app.appId,
      appSecret: fresh.plaintext,
      secretPrefix: fresh.keyPrefix,
      version: app.version,
      publicKeyPem: getEd25519PublicKeyPem(),
      createdAt: inserted.createdAt,
    },
  });
});

adminRoutes.patch('/applications/:id', requirePermission('apps.manage'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    enabled: z.boolean().optional(),
    hwidLock: z.boolean().optional(),
    maxDevices: z.number().int().min(1).max(100).optional(),
    version: z.string().trim().min(1).max(32).optional(),
    hwidResetCooldownHours: z.number().int().min(0).max(8760).optional(),
    maxHwidResets: z.number().int().min(0).max(100).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid update payload.' }, 400);
  }

  const db = await getDb();
  const [updated] = await db
    .update(applications)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(applications.id, id))
    .returning();
  if (!updated) return c.json({ error: 'Application not found.' }, 404);

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'app.update',
    target: updated.name,
    ipAddress: getClientIp(c),
  });

  return c.json({ application: updated });
});

adminRoutes.delete('/applications/:id', requirePermission('apps.manage'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const db = await getDb();
  const [deleted] = await db
    .delete(applications)
    .where(eq(applications.id, id))
    .returning();
  if (!deleted) return c.json({ error: 'Application not found.' }, 404);

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'app.delete',
    target: deleted.name,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

// Users (with Create User + Hours/Days/Months/Years/Exact DateTime/Lifetime)
adminRoutes.get('/users', requireRole('OWNER', 'ADMIN', 'MODERATOR'), async (c) => {
  const db = await getDb();
  const [allUsers, allApps, allDevices] = await Promise.all([
    db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
        permissions: users.permissions,
        status: users.status,
        mustChangePassword: users.mustChangePassword,
        appId: users.appId,
        expiresAt: users.expiresAt,
        subscriptionLevel: users.subscriptionLevel,
        note: users.note,
        failedLoginCount: users.failedLoginCount,
        lockedUntil: users.lockedUntil,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt)),
    db.select({ id: applications.id, name: applications.name }).from(applications),
    db.select({ userId: devices.userId }).from(devices),
  ]);

  const appMap = new Map(allApps.map((a) => [a.id, a.name]));
  const deviceCountMap = new Map<string, number>();
  for (const d of allDevices) {
    if (d.userId) {
      deviceCountMap.set(d.userId, (deviceCountMap.get(d.userId) ?? 0) + 1);
    }
  }

  return c.json({
    users: allUsers.map((u) => ({
      ...u,
      appName: u.appId ? appMap.get(u.appId) || 'Unassigned' : 'Global',
      devicesCount: deviceCountMap.get(u.id) ?? 0,
    })),
  });
});

adminRoutes.post('/users', requireRole('OWNER', 'ADMIN', 'MODERATOR'), async (c) => {
  const authUser = c.get('authUser');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    username: usernameSchema,
    password: passwordSchema,
    email: emailSchema.optional().or(z.literal('')),
    appId: z.string().uuid().optional().nullable(),
    subscriptionLevel: z.number().int().min(1).max(100).default(1),
    note: z.string().trim().max(240).optional(),
    duration: durationSchema,
  });

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Invalid user details.' },
      400
    );
  }

  const db = await getDb();
  const usernameLower = parsed.data.username.toLowerCase();
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.usernameLower, usernameLower))
    .limit(1);
  if (existing.length > 0) {
    return c.json({ error: 'Username already exists.' }, 409);
  }

  const cleanEmail = parsed.data.email?.trim() || null;
  if (cleanEmail) {
    const emailExists = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.emailLower, cleanEmail.toLowerCase()))
      .limit(1);
    if (emailExists.length > 0) {
      return c.json({ error: 'Email already exists.' }, 409);
    }
  }

  let expiresAt: Date | null = null;
  try {
    expiresAt = resolveExpiryFromDuration(parsed.data.duration as DurationInput).expiresAt;
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const [created] = await db
    .insert(users)
    .values({
      username: parsed.data.username,
      usernameLower,
      email: cleanEmail,
      emailLower: cleanEmail ? cleanEmail.toLowerCase() : null,
      passwordHash,
      role: 'USER',
      permissions: [],
      status: 'active',
      appId: parsed.data.appId || null,
      expiresAt,
      subscriptionLevel: parsed.data.subscriptionLevel,
      note: parsed.data.note || null,
    })
    .returning();

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'user.create',
    target: `${created.username} (${expiresAt ? `expires ${expiresAt.toISOString()}` : 'Lifetime'})`,
    ipAddress: getClientIp(c),
  });

  return c.json({ user: created }, 201);
});

adminRoutes.post('/users/:id/extend', requireRole('OWNER', 'ADMIN', 'MODERATOR'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ duration: durationSchema }).safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid duration payload.' }, 400);
  }

  const db = await getDb();
  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) return c.json({ error: 'User not found.' }, 404);

  const now = new Date();
  const baseDate =
    parsed.data.duration.mode === 'exact'
      ? now
      : target.expiresAt && target.expiresAt > now
        ? target.expiresAt
        : now;

  let expiresAt: Date | null = null;
  try {
    expiresAt = resolveExpiryFromDuration(
      parsed.data.duration as DurationInput,
      baseDate
    ).expiresAt;
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }

  const [updated] = await db
    .update(users)
    .set({ expiresAt, updatedAt: now })
    .where(eq(users.id, id))
    .returning();

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'user.extend_time',
    target: `${target.username} → ${expiresAt ? expiresAt.toISOString() : 'Lifetime'}`,
    ipAddress: getClientIp(c),
  });

  return c.json({ user: updated });
});

adminRoutes.patch('/users/:id/status', requirePermission('users.ban'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({ status: z.enum(['active', 'suspended', 'banned']) })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid status.' }, 400);

  const db = await getDb();
  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) return c.json({ error: 'User not found.' }, 404);
  if (target.role === 'OWNER') {
    return c.json({ error: 'OWNER account cannot be suspended or banned.' }, 403);
  }

  const [updated] = await db
    .update(users)
    .set({ status: parsed.data.status, updatedAt: new Date() })
    .where(eq(users.id, id))
    .returning();

  if (parsed.data.status !== 'active') {
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.userId, id));
  }

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: `user.${parsed.data.status}`,
    target: target.username,
    ipAddress: getClientIp(c),
  });

  return c.json({ user: updated });
});

adminRoutes.post('/users/:id/unlock', requirePermission('users.ban'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const db = await getDb();
  const [target] = await db
    .update(users)
    .set({ failedLoginCount: 0, lockedUntil: null, updatedAt: new Date() })
    .where(eq(users.id, id))
    .returning();
  if (!target) return c.json({ error: 'User not found.' }, 404);

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'user.unlock',
    target: target.username,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

adminRoutes.post(
  '/users/:id/reset-password',
  requirePermission('users.reset_password'),
  async (c) => {
    const authUser = c.get('authUser');
    const id = c.req.param('id') ?? '';
    const body = await c.req.json().catch(() => null);
    const parsed = z.object({ temporaryPassword: passwordSchema }).safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: parsed.error.issues[0]?.message || 'Invalid password.' },
        400
      );
    }

    const db = await getDb();
    const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!target) return c.json({ error: 'User not found.' }, 404);
    if (target.role === 'OWNER' && authUser.role !== 'OWNER') {
      return c.json({ error: 'Cannot reset OWNER password.' }, 403);
    }

    await db
      .update(users)
      .set({
        passwordHash: await hashPassword(parsed.data.temporaryPassword),
        mustChangePassword: true,
        failedLoginCount: 0,
        lockedUntil: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id));

    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.userId, id));

    await writeAuditLog({
      actorId: authUser.sub,
      actorUsername: authUser.username,
      actorRole: authUser.role,
      action: 'user.admin_password_reset',
      target: target.username,
      ipAddress: getClientIp(c),
    });

    return c.json({ ok: true });
  }
);

adminRoutes.delete('/users/:id', requirePermission('users.ban'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const db = await getDb();
  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) return c.json({ error: 'User not found.' }, 404);
  if (target.role === 'OWNER') {
    return c.json({ error: 'OWNER account cannot be deleted.' }, 403);
  }

  await db.delete(users).where(eq(users.id, id));
  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'user.delete',
    target: target.username,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

// Licenses
adminRoutes.get('/licenses', requireRole('OWNER', 'ADMIN', 'MODERATOR'), async (c) => {
  const db = await getDb();
  const [allLicenses, allApps, allUsers, allDevices] = await Promise.all([
    db.select().from(licenses).orderBy(desc(licenses.createdAt)),
    db.select({ id: applications.id, name: applications.name }).from(applications),
    db.select({ id: users.id, username: users.username }).from(users),
    db.select({ licenseId: devices.licenseId }).from(devices),
  ]);

  const appMap = new Map(allApps.map((a) => [a.id, a.name]));
  const userMap = new Map(allUsers.map((u) => [u.id, u.username]));
  const devMap = new Map<string, number>();
  for (const d of allDevices) {
    if (d.licenseId) devMap.set(d.licenseId, (devMap.get(d.licenseId) ?? 0) + 1);
  }

  return c.json({
    licenses: allLicenses.map((l) => ({
      ...l,
      appName: appMap.get(l.appId) || 'Unknown',
      assignedUser: l.userId ? userMap.get(l.userId) || null : null,
      devicesUsed: devMap.get(l.id) ?? 0,
    })),
  });
});

adminRoutes.post('/licenses', requirePermission('licenses.create'), async (c) => {
  const authUser = c.get('authUser');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    appId: z.string().uuid(),
    type: z.enum(['trial', 'subscription', 'lifetime']).default('subscription'),
    count: z.number().int().min(1).max(1000).default(1),
    prefix: z.string().trim().max(10).default('DRAGO'),
    maxDevices: z.number().int().min(1).max(100).default(1),
    note: z.string().trim().max(240).optional(),
    duration: durationSchema,
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Invalid license generation parameters.' },
      400
    );
  }

  const db = await getDb();
  const [app] = await db
    .select()
    .from(applications)
    .where(eq(applications.id, parsed.data.appId))
    .limit(1);
  if (!app) return c.json({ error: 'Target application not found.' }, 404);

  let durationSeconds: number | null = null;
  let fixedExpiresAt: Date | null = null;
  if (parsed.data.type !== 'lifetime' && parsed.data.duration.mode !== 'lifetime') {
    try {
      const resolved = resolveExpiryFromDuration(parsed.data.duration as DurationInput);
      durationSeconds = resolved.durationSeconds;
      if (parsed.data.duration.mode === 'exact') {
        fixedExpiresAt = resolved.expiresAt;
      }
    } catch (err) {
      return c.json({ error: (err as Error).message }, 400);
    }
  }

  const plaintextKeys: string[] = [];
  const rowsToInsert = Array.from({ length: parsed.data.count }, () => {
    const gen = generateLicenseKeyString(parsed.data.prefix);
    plaintextKeys.push(gen.plaintext);
    return {
      appId: app.id,
      keyHash: gen.hash,
      keyPrefix: gen.keyPrefix,
      type: parsed.data.type as LicenseType,
      status: 'unused' as LicenseStatus,
      durationSeconds,
      expiresAt: fixedExpiresAt,
      maxDevices: parsed.data.maxDevices,
      note: parsed.data.note || null,
    };
  });

  await db.insert(licenses).values(rowsToInsert);

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'license.generate',
    target: `${parsed.data.count} key(s) · ${app.name}`,
    ipAddress: getClientIp(c),
  });

  return c.json({ plaintextKeys }, 201);
});

adminRoutes.patch('/licenses/:id', requirePermission('licenses.ban'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    status: z.enum(['unused', 'active', 'suspended', 'banned', 'revoked', 'expired']).optional(),
    note: z.string().trim().max(240).optional(),
    duration: durationSchema.optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid license update.' }, 400);

  const db = await getDb();
  const [existing] = await db.select().from(licenses).where(eq(licenses.id, id)).limit(1);
  if (!existing) return c.json({ error: 'License not found.' }, 404);

  let nextExpiresAt = existing.expiresAt;
  if (parsed.data.duration) {
    try {
      const now = new Date();
      const base =
        parsed.data.duration.mode === 'exact'
          ? now
          : existing.expiresAt && existing.expiresAt > now
            ? existing.expiresAt
            : now;
      nextExpiresAt = resolveExpiryFromDuration(
        parsed.data.duration as DurationInput,
        base
      ).expiresAt;
    } catch (err) {
      return c.json({ error: (err as Error).message }, 400);
    }
  }

  const [updated] = await db
    .update(licenses)
    .set({
      status: parsed.data.status ?? existing.status,
      note: parsed.data.note !== undefined ? parsed.data.note : existing.note,
      expiresAt: nextExpiresAt,
      updatedAt: new Date(),
    })
    .where(eq(licenses.id, id))
    .returning();

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: `license.${parsed.data.status ?? 'update'}`,
    target: existing.keyPrefix,
    ipAddress: getClientIp(c),
  });

  return c.json({ license: updated });
});

adminRoutes.delete('/licenses/:id', requirePermission('licenses.ban'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const db = await getDb();
  const [deleted] = await db.delete(licenses).where(eq(licenses.id, id)).returning();
  if (!deleted) return c.json({ error: 'License not found.' }, 404);

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'license.delete',
    target: deleted.keyPrefix,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

// Subscriptions
adminRoutes.get('/subscriptions', requireRole('OWNER', 'ADMIN', 'MODERATOR'), async (c) => {
  const db = await getDb();
  const [plans, apps] = await Promise.all([
    db.select().from(subscriptionPlans).orderBy(desc(subscriptionPlans.createdAt)),
    db.select({ id: applications.id, name: applications.name }).from(applications),
  ]);
  const appMap = new Map(apps.map((a) => [a.id, a.name]));
  return c.json({
    plans: plans.map((p) => ({
      ...p,
      appName: appMap.get(p.appId) || 'Unknown',
    })),
  });
});

adminRoutes.post('/subscriptions', requirePermission('apps.manage'), async (c) => {
  const authUser = c.get('authUser');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    appId: z.string().uuid(),
    name: z.string().trim().min(2).max(64),
    level: z.number().int().min(1).max(100).default(1),
    durationDays: z.number().int().min(1).max(3650).default(30),
    maxDevices: z.number().int().min(1).max(100).default(1),
    priceLabel: z.string().trim().max(32).default('$19 / mo'),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid plan details.' }, 400);

  const db = await getDb();
  const [created] = await db
    .insert(subscriptionPlans)
    .values(parsed.data)
    .returning();

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'subscription_plan.create',
    target: created.name,
    ipAddress: getClientIp(c),
  });

  return c.json({ plan: created }, 201);
});

adminRoutes.delete('/subscriptions/:id', requirePermission('apps.manage'), async (c) => {
  const id = c.req.param('id') ?? '';
  const db = await getDb();
  await db.delete(subscriptionPlans).where(eq(subscriptionPlans.id, id));
  return c.json({ ok: true });
});

// Devices & HWID
adminRoutes.get('/devices', requireRole('OWNER', 'ADMIN', 'MODERATOR'), async (c) => {
  const db = await getDb();
  const [allDevices, allApps, allUsers] = await Promise.all([
    db.select().from(devices).orderBy(desc(devices.lastSeenAt)),
    db.select({ id: applications.id, name: applications.name }).from(applications),
    db.select({ id: users.id, username: users.username }).from(users),
  ]);
  const appMap = new Map(allApps.map((a) => [a.id, a.name]));
  const userMap = new Map(allUsers.map((u) => [u.id, u.username]));

  return c.json({
    devices: allDevices.map((d) => ({
      ...d,
      appName: appMap.get(d.appId) || 'Unknown',
      username: d.userId ? userMap.get(d.userId) || 'Unknown' : 'Key-Bound',
    })),
  });
});

adminRoutes.delete('/devices/:id', requirePermission('licenses.ban'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const db = await getDb();
  const [deleted] = await db.delete(devices).where(eq(devices.id, id)).returning();
  if (!deleted) return c.json({ error: 'Device not found.' }, 404);

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'device.remove',
    target: deleted.label,
    ipAddress: getClientIp(c),
  });

  return c.json({ ok: true });
});

// API Logs
adminRoutes.get('/api-logs', requirePermission('logs.view'), async (c) => {
  const db = await getDb();
  const rows = await db.select().from(apiLogs).orderBy(desc(apiLogs.createdAt)).limit(200);
  return c.json({ logs: rows });
});

// Security Center
adminRoutes.get('/security', requirePermission('security.manage'), async (c) => {
  const db = await getDb();
  const [events, rules, sys] = await Promise.all([
    db.select().from(securityEvents).orderBy(desc(securityEvents.createdAt)).limit(100),
    db.select().from(ipRules).orderBy(desc(ipRules.createdAt)),
    db.select().from(settings).where(eq(settings.key, 'system')).limit(1),
  ]);
  return c.json({
    events,
    rules,
    config: sys[0]?.value ?? { rateLimitPerMin: 60, dryRunFirewall: false },
  });
});

adminRoutes.post('/security/ip-rules', requirePermission('security.manage'), async (c) => {
  const authUser = c.get('authUser');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    ipAddress: z.string().trim().min(3).max(64),
    action: z.enum(['allow', 'block']),
    reason: z.string().trim().min(2).max(200),
    dryRun: z.boolean().default(false),
    durationHours: z.number().int().min(1).max(8760).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid IP rule.' }, 400);

  const db = await getDb();
  const expiresAt = parsed.data.durationHours
    ? new Date(Date.now() + parsed.data.durationHours * 3600 * 1000)
    : null;

  const [created] = await db
    .insert(ipRules)
    .values({
      ipAddress: parsed.data.ipAddress,
      action: parsed.data.action,
      reason: parsed.data.reason,
      dryRun: parsed.data.dryRun,
      expiresAt,
    })
    .returning();

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: `security.ip_${parsed.data.action}`,
    target: parsed.data.ipAddress,
    ipAddress: getClientIp(c),
  });

  return c.json({ rule: created }, 201);
});

adminRoutes.delete(
  '/security/ip-rules/:id',
  requirePermission('security.manage'),
  async (c) => {
    const authUser = c.get('authUser');
    const id = c.req.param('id') ?? '';
    const db = await getDb();
    const [deleted] = await db.delete(ipRules).where(eq(ipRules.id, id)).returning();
    if (!deleted) return c.json({ error: 'Rule not found.' }, 404);

    await writeAuditLog({
      actorId: authUser.sub,
      actorUsername: authUser.username,
      actorRole: authUser.role,
      action: 'security.ip_rule_remove',
      target: deleted.ipAddress,
      ipAddress: getClientIp(c),
    });

    return c.json({ ok: true });
  }
);

// Announcements
adminRoutes.get('/announcements', requireRole('OWNER', 'ADMIN', 'MODERATOR'), async (c) => {
  const db = await getDb();
  const [items, apps, allUsers] = await Promise.all([
    db.select().from(announcements).orderBy(desc(announcements.createdAt)),
    db.select({ id: applications.id, name: applications.name }).from(applications),
    db.select({ id: users.id, username: users.username }).from(users),
  ]);
  const appMap = new Map(apps.map((a) => [a.id, a.name]));
  const userMap = new Map(allUsers.map((u) => [u.id, u.username]));

  return c.json({
    announcements: items.map((a) => ({
      ...a,
      appName: a.appId ? appMap.get(a.appId) || 'Unknown' : 'All Applications',
      author: a.authorId ? userMap.get(a.authorId) || 'System' : 'System',
    })),
  });
});

adminRoutes.post(
  '/announcements',
  requirePermission('announcements.manage'),
  async (c) => {
    const authUser = c.get('authUser');
    const body = await c.req.json().catch(() => null);
    const schema = z.object({
      appId: z.string().uuid().nullable().optional(),
      title: z.string().trim().min(2).max(120),
      body: z.string().trim().min(2).max(2000),
      priority: z.enum(['normal', 'important', 'urgent']).default('normal'),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Invalid announcement.' }, 400);

    const db = await getDb();
    const [created] = await db
      .insert(announcements)
      .values({
        appId: parsed.data.appId || null,
        title: parsed.data.title,
        body: parsed.data.body,
        priority: parsed.data.priority,
        authorId: authUser.sub,
      })
      .returning();

    await writeAuditLog({
      actorId: authUser.sub,
      actorUsername: authUser.username,
      actorRole: authUser.role,
      action: 'announcement.create',
      target: created.title,
      ipAddress: getClientIp(c),
    });

    return c.json({ announcement: created }, 201);
  }
);

adminRoutes.delete(
  '/announcements/:id',
  requirePermission('announcements.manage'),
  async (c) => {
    const id = c.req.param('id') ?? '';
    const db = await getDb();
    await db.delete(announcements).where(eq(announcements.id, id));
    return c.json({ ok: true });
  }
);

// App Variables
adminRoutes.get('/variables', requirePermission('variables.manage'), async (c) => {
  const db = await getDb();
  const [items, apps, allUsers] = await Promise.all([
    db.select().from(appVariables).orderBy(desc(appVariables.updatedAt)),
    db.select({ id: applications.id, name: applications.name }).from(applications),
    db.select({ id: users.id, username: users.username }).from(users),
  ]);
  const appMap = new Map(apps.map((a) => [a.id, a.name]));
  const userMap = new Map(allUsers.map((u) => [u.id, u.username]));

  return c.json({
    variables: items.map((v) => ({
      ...v,
      appName: appMap.get(v.appId) || 'Unknown',
      targetUser: v.userId ? userMap.get(v.userId) || null : null,
    })),
  });
});

adminRoutes.post('/variables', requirePermission('variables.manage'), async (c) => {
  const authUser = c.get('authUser');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    appId: z.string().uuid(),
    key: z.string().trim().min(1).max(64),
    value: z.string().trim().min(1).max(2000),
    scope: z.enum(['global', 'per_user']).default('global'),
    userId: z.string().uuid().nullable().optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid variable payload.' }, 400);

  const db = await getDb();
  const [created] = await db
    .insert(appVariables)
    .values({
      appId: parsed.data.appId,
      key: parsed.data.key,
      value: parsed.data.value,
      scope: parsed.data.scope,
      userId: parsed.data.scope === 'per_user' ? parsed.data.userId || null : null,
    })
    .returning();

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'variable.create',
    target: created.key,
    ipAddress: getClientIp(c),
  });

  return c.json({ variable: created }, 201);
});

adminRoutes.delete('/variables/:id', requirePermission('variables.manage'), async (c) => {
  const id = c.req.param('id') ?? '';
  const db = await getDb();
  await db.delete(appVariables).where(eq(appVariables.id, id));
  return c.json({ ok: true });
});

// Admins & RBAC
adminRoutes.get('/admins', requirePermission('admins.manage'), async (c) => {
  const db = await getDb();
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      role: users.role,
      permissions: users.permissions,
      status: users.status,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt));

  return c.json({
    admins: rows.filter((r) => r.role !== 'USER'),
    availablePermissions: ALL_ADMIN_PERMISSIONS,
  });
});

adminRoutes.post('/admins', requirePermission('admins.manage'), async (c) => {
  const authUser = c.get('authUser');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    username: usernameSchema,
    password: passwordSchema,
    role: z.enum(['ADMIN', 'MODERATOR']),
    permissions: z.array(z.string()).default([]),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Invalid operator input.' },
      400
    );
  }

  const db = await getDb();
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.usernameLower, parsed.data.username.toLowerCase()))
    .limit(1);
  if (existing.length > 0) {
    return c.json({ error: 'Username already exists.' }, 409);
  }

  const [created] = await db
    .insert(users)
    .values({
      username: parsed.data.username,
      usernameLower: parsed.data.username.toLowerCase(),
      passwordHash: await hashPassword(parsed.data.password),
      role: parsed.data.role,
      permissions: parsed.data.permissions,
      status: 'active',
    })
    .returning();

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'admin.create',
    target: `${created.username} (${created.role})`,
    ipAddress: getClientIp(c),
  });

  return c.json({ admin: created }, 201);
});

adminRoutes.patch('/admins/:id', requirePermission('admins.manage'), async (c) => {
  const authUser = c.get('authUser');
  const id = c.req.param('id') ?? '';
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    permissions: z.array(z.string()).optional(),
    status: z.enum(['active', 'suspended', 'banned']).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid payload.' }, 400);

  const db = await getDb();
  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) return c.json({ error: 'Operator not found.' }, 404);
  if (target.role === 'OWNER') {
    return c.json({ error: 'OWNER permissions cannot be altered.' }, 403);
  }

  const [updated] = await db
    .update(users)
    .set({
      permissions: parsed.data.permissions ?? target.permissions,
      status: parsed.data.status ?? target.status,
      updatedAt: new Date(),
    })
    .where(eq(users.id, id))
    .returning();

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'admin.update',
    target: target.username,
    ipAddress: getClientIp(c),
  });

  return c.json({ admin: updated });
});

// Settings
adminRoutes.get('/settings', requirePermission('settings.manage'), async (c) => {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, 'system'))
    .limit(1);
  return c.json({
    settings: row?.value ?? {
      siteName: 'DRAGO AUTH',
      registrationOpen: true,
      skewSeconds: 30,
      rateLimitPerMin: 60,
      dryRunFirewall: false,
    },
  });
});

adminRoutes.patch('/settings', requirePermission('settings.manage'), async (c) => {
  const authUser = c.get('authUser');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    siteName: z.string().trim().min(2).max(64).optional(),
    registrationOpen: z.boolean().optional(),
    skewSeconds: z.number().int().min(5).max(300).optional(),
    rateLimitPerMin: z.number().int().min(5).max(5000).optional(),
    dryRunFirewall: z.boolean().optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid settings.' }, 400);

  const db = await getDb();
  const [existing] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, 'system'))
    .limit(1);

  const merged = {
    ...(existing?.value ?? {
      siteName: 'DRAGO AUTH',
      registrationOpen: true,
      skewSeconds: 30,
      rateLimitPerMin: 60,
      dryRunFirewall: false,
    }),
    ...parsed.data,
  };

  await db
    .insert(settings)
    .values({ key: 'system', value: merged, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: merged, updatedAt: new Date() },
    });

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'settings.update',
    target: 'system',
    ipAddress: getClientIp(c),
  });

  return c.json({ settings: merged });
});

// Audit Logs
adminRoutes.get('/audit-logs', requirePermission('logs.view'), async (c) => {
  const db = await getDb();
  const logs = await db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(200);
  return c.json({ logs });
});
