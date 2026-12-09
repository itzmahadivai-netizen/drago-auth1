import crypto from 'node:crypto';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { and, desc, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { ALL_ADMIN_PERMISSIONS } from '../db/bootstrap.js';
import {
  loginHistory,
  passwordResetTokens,
  recoveryCodes,
  sessions,
  settings,
  users,
} from '../db/schema.js';
import {
  getClientIp,
  requireAuth,
  writeAuditLog,
  type AuthEnv,
} from '../middleware/auth.js';
import {
  generateRandomHex,
  generateRecoveryCodeBatch,
  hashPassword,
  sha256Hex,
  signAccessToken,
  verifyDummyPassword,
  verifyPassword,
} from '../services/crypto.js';
import { getEmailProvider } from '../services/email.js';
import {
  consumeRateLimit,
  isIpBlocked,
  recordSecurityEvent,
} from '../services/rateLimit.js';
import {
  emailSchema,
  forgotPasswordFormSchema,
  loginFormSchema,
  passwordSchema,
  usernameSchema,
} from '../../src/lib/validation.js';
import type { UserRole } from '../../src/types/index.js';

const REFRESH_COOKIE_NAME = 'drago_refresh';
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function setRefreshCookie(c: Parameters<typeof setCookie>[0], rawToken: string) {
  const isProd = process.env.NODE_ENV === 'production';
  setCookie(c, REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'Lax',
    path: '/',
    maxAge: 30 * 24 * 60 * 60,
  });
}

export const authRoutes = new Hono<AuthEnv>();

authRoutes.get('/setup-status', async (c) => {
  const db = await getDb();
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users);
  return c.json({ needsInitialOwner: (row?.count ?? 0) === 0 });
});

authRoutes.post('/register', async (c) => {
  const ip = getClientIp(c);
  const rl = await consumeRateLimit(`auth:register:${ip}`, 12, 300);
  if (!rl.allowed) {
    return c.json({ error: 'Too many registration requests. Try again later.' }, 429);
  }

  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Invalid registration details.' },
      400
    );
  }

  const db = await getDb();
  const [userCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users);
  const isFirstUser = (userCount?.count ?? 0) === 0;

  if (!isFirstUser) {
    const [sys] = await db
      .select()
      .from(settings)
      .where(eq(settings.key, 'system'))
      .limit(1);
    const regOpen = sys?.value?.registrationOpen !== false;
    if (!regOpen) {
      return c.json({ error: 'Public registration is currently disabled.' }, 403);
    }
  }

  const usernameLower = parsed.data.username.toLowerCase();
  const emailLower = parsed.data.email.toLowerCase();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.usernameLower, usernameLower))
    .limit(1);
  if (existing.length > 0) {
    return c.json({ error: 'Username is already taken.' }, 409);
  }

  const existingEmail = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.emailLower, emailLower))
    .limit(1);
  if (existingEmail.length > 0) {
    return c.json({ error: 'Email is already registered.' }, 409);
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const role: UserRole = isFirstUser ? 'OWNER' : 'USER';
  const permissions = isFirstUser ? [...ALL_ADMIN_PERMISSIONS] : [];

  const [createdUser] = await db
    .insert(users)
    .values({
      username: parsed.data.username,
      usernameLower,
      email: parsed.data.email,
      emailLower,
      passwordHash,
      role,
      permissions,
      status: 'active',
      lastLoginAt: new Date(),
    })
    .returning();

  const recovery = generateRecoveryCodeBatch(8);
  await db.insert(recoveryCodes).values(
    recovery.hashes.map((codeHash) => ({
      userId: createdUser.id,
      codeHash,
    }))
  );

  const familyId = crypto.randomUUID();
  const rawRefresh = generateRandomHex(32);
  const [session] = await db
    .insert(sessions)
    .values({
      userId: createdUser.id,
      familyId,
      tokenHash: sha256Hex(rawRefresh),
      ipAddress: ip,
      userAgent: c.req.header('user-agent') || 'Unknown',
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    })
    .returning();

  const accessToken = await signAccessToken({
    sub: createdUser.id,
    username: createdUser.username,
    role: createdUser.role as UserRole,
    permissions,
    sessionId: session.id,
  });

  setRefreshCookie(c, rawRefresh);

  return c.json(
    {
      accessToken,
      user: {
        id: createdUser.id,
        username: createdUser.username,
        email: createdUser.email,
        role: createdUser.role,
        permissions,
        mustChangePassword: createdUser.mustChangePassword,
      },
      recoveryCodes: recovery.plaintext,
    },
    201
  );
});

authRoutes.post('/login', async (c) => {
  const ip = getClientIp(c);
  const ipCheck = await isIpBlocked(ip);
  if (ipCheck.blocked) {
    return c.json({ error: 'Access temporarily restricted from this IP.' }, 403);
  }

  const ipRate = await consumeRateLimit(`auth:login:ip:${ip}`, 25, 60);
  if (!ipRate.allowed) {
    await recordSecurityEvent({
      type: 'Burst Login Rate Limit',
      severity: 'high',
      sourceIp: ip,
      actor: 'unknown',
      detail: 'IP exceeded login rate threshold.',
      mitigated: true,
    });
    return c.json({ error: 'Too many login attempts. Please wait and retry.' }, 429);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = loginFormSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid username or password.' }, 401);
  }

  const usernameLower = parsed.data.username.toLowerCase();
  const userRate = await consumeRateLimit(`auth:login:user:${usernameLower}`, 15, 300);
  if (!userRate.allowed) {
    return c.json({ error: 'Too many login attempts. Please wait and retry.' }, 429);
  }

  const db = await getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.usernameLower, usernameLower))
    .limit(1);

  const ua = c.req.header('user-agent') || 'Unknown';

  if (!user) {
    await verifyDummyPassword(parsed.data.password);
    await db.insert(loginHistory).values({
      usernameAttempt: parsed.data.username,
      ipAddress: ip,
      userAgent: ua,
      success: false,
      reason: 'unknown_user',
    });
    return c.json({ error: 'Invalid username or password.' }, 401);
  }

  if (user.lockedUntil && user.lockedUntil > new Date() && user.role !== 'OWNER') {
    await db.insert(loginHistory).values({
      userId: user.id,
      usernameAttempt: user.username,
      ipAddress: ip,
      userAgent: ua,
      success: false,
      reason: 'locked_out',
    });
    return c.json(
      { error: 'Account temporarily locked due to failed attempts. Try again later.' },
      423
    );
  }

  const validPassword = await verifyPassword(user.passwordHash, parsed.data.password);
  if (!validPassword) {
    const nextFailed = user.failedLoginCount + 1;
    let lockedUntil: Date | null = null;
    if (nextFailed >= 5 && user.role !== 'OWNER') {
      const lockMinutes = Math.min(60, Math.pow(2, nextFailed - 5));
      lockedUntil = new Date(Date.now() + lockMinutes * 60 * 1000);
      await recordSecurityEvent({
        type: 'Brute-Force Lockout',
        severity: 'high',
        sourceIp: ip,
        actor: user.username,
        detail: `${nextFailed} consecutive failed logins; locked for ${lockMinutes}m.`,
        mitigated: true,
      });
    }

    await db
      .update(users)
      .set({
        failedLoginCount: nextFailed,
        lockedUntil,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    await db.insert(loginHistory).values({
      userId: user.id,
      usernameAttempt: user.username,
      ipAddress: ip,
      userAgent: ua,
      success: false,
      reason: 'invalid_password',
    });

    return c.json({ error: 'Invalid username or password.' }, 401);
  }

  if (user.status !== 'active') {
    return c.json({ error: `Account is ${user.status}. Contact an administrator.` }, 403);
  }
  if (user.expiresAt && user.expiresAt <= new Date() && user.role === 'USER') {
    return c.json({ error: 'Your account duration has expired.' }, 403);
  }

  await db
    .update(users)
    .set({
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  await db.insert(loginHistory).values({
    userId: user.id,
    usernameAttempt: user.username,
    ipAddress: ip,
    userAgent: ua,
    success: true,
  });

  const familyId = crypto.randomUUID();
  const rawRefresh = generateRandomHex(32);
  const [session] = await db
    .insert(sessions)
    .values({
      userId: user.id,
      familyId,
      tokenHash: sha256Hex(rawRefresh),
      ipAddress: ip,
      userAgent: ua,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    })
    .returning();

  const permissions = Array.isArray(user.permissions) ? user.permissions : [];
  const accessToken = await signAccessToken({
    sub: user.id,
    username: user.username,
    role: user.role as UserRole,
    permissions,
    sessionId: session.id,
  });

  setRefreshCookie(c, rawRefresh);

  return c.json({
    accessToken,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      permissions,
      mustChangePassword: user.mustChangePassword,
      expiresAt: user.expiresAt,
    },
  });
});

authRoutes.post('/refresh', async (c) => {
  const rawToken = getCookie(c, REFRESH_COOKIE_NAME);
  if (!rawToken) {
    return c.json({ error: 'Refresh session missing.' }, 401);
  }

  const db = await getDb();
  const tokenHash = sha256Hex(rawToken);
  const [session] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);

  if (!session) {
    deleteCookie(c, REFRESH_COOKIE_NAME, { path: '/' });
    return c.json({ error: 'Invalid refresh token.' }, 401);
  }

  // Reuse detection: if token was already rotated or revoked, revoke entire token family!
  if (session.rotatedAt || session.revokedAt) {
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.familyId, session.familyId));
    await recordSecurityEvent({
      type: 'Refresh Token Reuse Detected',
      severity: 'critical',
      sourceIp: getClientIp(c),
      actor: session.userId,
      detail: `Token family ${session.familyId} revoked due to reuse attempt.`,
      mitigated: true,
    });
    deleteCookie(c, REFRESH_COOKIE_NAME, { path: '/' });
    return c.json({ error: 'Session invalidated due to token reuse.' }, 401);
  }

  if (session.expiresAt <= new Date()) {
    deleteCookie(c, REFRESH_COOKIE_NAME, { path: '/' });
    return c.json({ error: 'Refresh session expired.' }, 401);
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);

  if (!user || user.status !== 'active') {
    deleteCookie(c, REFRESH_COOKIE_NAME, { path: '/' });
    return c.json({ error: 'Account unavailable.' }, 403);
  }

  const now = new Date();
  await db
    .update(sessions)
    .set({ rotatedAt: now })
    .where(eq(sessions.id, session.id));

  const nextRawRefresh = generateRandomHex(32);
  const [nextSession] = await db
    .insert(sessions)
    .values({
      userId: user.id,
      familyId: session.familyId,
      tokenHash: sha256Hex(nextRawRefresh),
      ipAddress: getClientIp(c),
      userAgent: c.req.header('user-agent') || session.userAgent,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    })
    .returning();

  const permissions = Array.isArray(user.permissions) ? user.permissions : [];
  const accessToken = await signAccessToken({
    sub: user.id,
    username: user.username,
    role: user.role as UserRole,
    permissions,
    sessionId: nextSession.id,
  });

  setRefreshCookie(c, nextRawRefresh);

  return c.json({
    accessToken,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      permissions,
      mustChangePassword: user.mustChangePassword,
      expiresAt: user.expiresAt,
    },
  });
});

authRoutes.post('/logout', async (c) => {
  const rawToken = getCookie(c, REFRESH_COOKIE_NAME);
  if (rawToken) {
    const db = await getDb();
    const [session] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, sha256Hex(rawToken)))
      .limit(1);
    if (session) {
      await db
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.familyId, session.familyId));
    }
  }
  deleteCookie(c, REFRESH_COOKIE_NAME, { path: '/' });
  return c.json({ ok: true });
});

authRoutes.get('/me', requireAuth, async (c) => {
  const authUser = c.get('authUser');
  const db = await getDb();
  const [user] = await db
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      role: users.role,
      permissions: users.permissions,
      status: users.status,
      mustChangePassword: users.mustChangePassword,
      expiresAt: users.expiresAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, authUser.sub))
    .limit(1);

  if (!user) return c.json({ error: 'User not found.' }, 404);
  return c.json({ user });
});

authRoutes.post('/change-password', requireAuth, async (c) => {
  const authUser = c.get('authUser');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: passwordSchema,
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Invalid password input.' },
      400
    );
  }

  const db = await getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, authUser.sub))
    .limit(1);
  if (!user) return c.json({ error: 'User not found.' }, 404);

  const ok = await verifyPassword(user.passwordHash, parsed.data.currentPassword);
  if (!ok) {
    return c.json({ error: 'Current password is incorrect.' }, 400);
  }

  const newHash = await hashPassword(parsed.data.newPassword);
  await db
    .update(users)
    .set({
      passwordHash: newHash,
      mustChangePassword: false,
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, user.id), ne(sessions.id, authUser.sessionId)));

  return c.json({ ok: true });
});

authRoutes.post('/forgot-password', async (c) => {
  const ip = getClientIp(c);
  await consumeRateLimit(`auth:forgot:${ip}`, 10, 300);

  const genericMessage =
    'If a matching account exists, a single-use password reset link has been sent.';

  const body = await c.req.json().catch(() => null);
  const parsed = forgotPasswordFormSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ message: genericMessage });
  }

  const idLower = parsed.data.identifier.toLowerCase();
  const db = await getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(
      idLower.includes('@')
        ? eq(users.emailLower, idLower)
        : eq(users.usernameLower, idLower)
    )
    .limit(1);

  if (!user || !user.email) {
    return c.json({ message: genericMessage });
  }

  const now = new Date();
  await db
    .update(passwordResetTokens)
    .set({ usedAt: now })
    .where(
      and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt))
    );

  const rawToken = generateRandomHex(32);
  await db.insert(passwordResetTokens).values({
    userId: user.id,
    tokenHash: sha256Hex(rawToken),
    expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
  });

  const appUrl = process.env.APP_URL?.replace(/\/$/, '') || 'http://localhost:3000';
  const resetUrl = `${appUrl}/reset-password?token=${rawToken}`;
  await getEmailProvider().send({
    to: user.email,
    subject: 'DRAGO AUTH — Password Reset Request',
    text: `Hello ${user.username},\n\nUse this one-time link within 30 minutes to reset your password:\n${resetUrl}\n\nReset token: ${rawToken}\n`,
    html: `<p>Hello <strong>${user.username}</strong>,</p><p>Use this one-time link within 30 minutes to reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
  });

  return c.json({ message: genericMessage });
});

authRoutes.post('/reset-password', async (c) => {
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    token: z.string().trim().min(16),
    password: passwordSchema,
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Invalid reset request.' },
      400
    );
  }

  const db = await getDb();
  const now = new Date();
  const [tokenRow] = await db
    .select()
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, sha256Hex(parsed.data.token)),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, now)
      )
    )
    .limit(1);

  if (!tokenRow) {
    return c.json({ error: 'Reset token is invalid or has expired.' }, 400);
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, tokenRow.userId))
    .limit(1);
  if (!user) {
    return c.json({ error: 'Account unavailable.' }, 404);
  }

  const newHash = await hashPassword(parsed.data.password);
  await db
    .update(passwordResetTokens)
    .set({ usedAt: now })
    .where(eq(passwordResetTokens.id, tokenRow.id));

  await db
    .update(users)
    .set({
      passwordHash: newHash,
      mustChangePassword: false,
      failedLoginCount: 0,
      lockedUntil: null,
      updatedAt: now,
    })
    .where(eq(users.id, user.id));

  await db
    .update(sessions)
    .set({ revokedAt: now })
    .where(eq(sessions.userId, user.id));

  if (user.email) {
    await getEmailProvider().send({
      to: user.email,
      subject: 'DRAGO AUTH — Password Changed',
      text: `Your DRAGO AUTH password for ${user.username} was reset and all active sessions were revoked.`,
      html: `<p>Your DRAGO AUTH password for <strong>${user.username}</strong> was reset and all active sessions were revoked.</p>`,
    });
  }

  return c.json({ ok: true });
});

authRoutes.post('/recovery-reset', async (c) => {
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    username: usernameSchema,
    recoveryCode: z.string().trim().min(6),
    password: passwordSchema,
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Invalid recovery submission.' },
      400
    );
  }

  const db = await getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.usernameLower, parsed.data.username.toLowerCase()))
    .limit(1);

  if (!user) {
    return c.json({ error: 'Invalid username or recovery code.' }, 400);
  }

  const codeHash = sha256Hex(parsed.data.recoveryCode.toUpperCase());
  const [codeRow] = await db
    .select()
    .from(recoveryCodes)
    .where(
      and(
        eq(recoveryCodes.userId, user.id),
        eq(recoveryCodes.codeHash, codeHash),
        isNull(recoveryCodes.usedAt)
      )
    )
    .limit(1);

  if (!codeRow) {
    return c.json({ error: 'Invalid username or recovery code.' }, 400);
  }

  const now = new Date();
  await db
    .update(recoveryCodes)
    .set({ usedAt: now })
    .where(eq(recoveryCodes.id, codeRow.id));

  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(parsed.data.password),
      mustChangePassword: false,
      failedLoginCount: 0,
      lockedUntil: null,
      updatedAt: now,
    })
    .where(eq(users.id, user.id));

  await db
    .update(sessions)
    .set({ revokedAt: now })
    .where(eq(sessions.userId, user.id));

  return c.json({ ok: true });
});

authRoutes.post('/recovery-codes/regenerate', requireAuth, async (c) => {
  const authUser = c.get('authUser');
  const db = await getDb();
  const now = new Date();

  await db
    .update(recoveryCodes)
    .set({ usedAt: now })
    .where(and(eq(recoveryCodes.userId, authUser.sub), isNull(recoveryCodes.usedAt)));

  const batch = generateRecoveryCodeBatch(8);
  await db.insert(recoveryCodes).values(
    batch.hashes.map((codeHash) => ({
      userId: authUser.sub,
      codeHash,
    }))
  );

  await writeAuditLog({
    actorId: authUser.sub,
    actorUsername: authUser.username,
    actorRole: authUser.role,
    action: 'auth.recovery_codes_regenerated',
    target: authUser.username,
    ipAddress: getClientIp(c),
  });

  return c.json({ recoveryCodes: batch.plaintext });
});

authRoutes.get('/sessions', requireAuth, async (c) => {
  const authUser = c.get('authUser');
  const db = await getDb();
  const rows = await db
    .select({
      id: sessions.id,
      ipAddress: sessions.ipAddress,
      userAgent: sessions.userAgent,
      lastActiveAt: sessions.lastActiveAt,
      createdAt: sessions.createdAt,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .where(
      and(
        eq(sessions.userId, authUser.sub),
        isNull(sessions.revokedAt),
        isNull(sessions.rotatedAt)
      )
    )
    .orderBy(desc(sessions.lastActiveAt));

  return c.json({
    sessions: rows.map((row) => ({
      ...row,
      current: row.id === authUser.sessionId,
    })),
  });
});

authRoutes.delete('/sessions/:id', requireAuth, async (c) => {
  const authUser = c.get('authUser');
  const sessionId = c.req.param('id') ?? '';
  const db = await getDb();

  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, authUser.sub)));

  return c.json({ ok: true });
});

authRoutes.post('/sessions/revoke-others', requireAuth, async (c) => {
  const authUser = c.get('authUser');
  const db = await getDb();

  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(
      and(eq(sessions.userId, authUser.sub), ne(sessions.id, authUser.sessionId))
    );

  return c.json({ ok: true });
});

authRoutes.get('/login-history', requireAuth, async (c) => {
  const authUser = c.get('authUser');
  const db = await getDb();
  const rows = await db
    .select()
    .from(loginHistory)
    .where(eq(loginHistory.userId, authUser.sub))
    .orderBy(desc(loginHistory.createdAt))
    .limit(25);

  return c.json({ history: rows });
});
