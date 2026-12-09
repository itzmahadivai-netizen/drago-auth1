import type { Context, Next } from 'hono';
import { eq } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { auditLogs, users } from '../db/schema.js';
import { verifyAccessToken, type AccessTokenClaims } from '../services/crypto.js';
import type { UserRole } from '../../src/types/index.js';

export interface AuthEnv {
  Variables: {
    authUser: AccessTokenClaims;
  };
}

export function getClientIp(c: Context): string {
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return c.req.header('x-real-ip')?.trim() || '127.0.0.1';
}

export async function writeAuditLog(input: {
  actorId: string | null;
  actorUsername: string;
  actorRole: string;
  action: string;
  target: string;
  ipAddress: string;
}) {
  const db = await getDb();
  await db.insert(auditLogs).values({
    actorId: input.actorId,
    actorUsername: input.actorUsername,
    actorRole: input.actorRole,
    action: input.action,
    target: input.target,
    ipAddress: input.ipAddress,
  });
}

export async function requireAuth(c: Context<AuthEnv>, next: Next) {
  const authHeader = c.req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Authentication required.' }, 401);
  }
  const token = authHeader.slice(7).trim();
  const claims = await verifyAccessToken(token);
  if (!claims) {
    return c.json({ error: 'Invalid or expired access token.' }, 401);
  }

  const db = await getDb();
  const [userRow] = await db
    .select({
      id: users.id,
      username: users.username,
      role: users.role,
      permissions: users.permissions,
      status: users.status,
      expiresAt: users.expiresAt,
    })
    .from(users)
    .where(eq(users.id, claims.sub))
    .limit(1);

  if (!userRow || userRow.status !== 'active') {
    return c.json({ error: 'Account is inactive or unavailable.' }, 403);
  }
  if (userRow.expiresAt && userRow.expiresAt <= new Date() && userRow.role === 'USER') {
    return c.json({ error: 'Account access duration has expired.' }, 403);
  }

  c.set('authUser', {
    sub: userRow.id,
    username: userRow.username,
    role: userRow.role as UserRole,
    permissions: Array.isArray(userRow.permissions) ? userRow.permissions : [],
    sessionId: claims.sessionId,
  });

  await next();
}

export function requireRole(...roles: UserRole[]) {
  return async (c: Context<AuthEnv>, next: Next) => {
    const authUser = c.get('authUser');
    if (!authUser) {
      return c.json({ error: 'Authentication required.' }, 401);
    }
    if (authUser.role === 'OWNER' || roles.includes(authUser.role)) {
      await next();
      return;
    }
    return c.json({ error: 'Insufficient role privileges.' }, 403);
  };
}

export function requirePermission(permission: string) {
  return async (c: Context<AuthEnv>, next: Next) => {
    const authUser = c.get('authUser');
    if (!authUser) {
      return c.json({ error: 'Authentication required.' }, 401);
    }
    if (authUser.role === 'OWNER') {
      await next();
      return;
    }
    if (
      (authUser.role === 'ADMIN' || authUser.role === 'MODERATOR') &&
      authUser.permissions.includes(permission)
    ) {
      await next();
      return;
    }
    return c.json({ error: `Missing required permission: ${permission}` }, 403);
  };
}
