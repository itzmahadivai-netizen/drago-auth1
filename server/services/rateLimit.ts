import { and, eq, gt, isNull, or } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { ipRules, rateLimits, securityEvents } from '../db/schema.js';

export async function consumeRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const db = await getDb();
  const now = new Date();
  const [existing] = await db
    .select()
    .from(rateLimits)
    .where(eq(rateLimits.key, key))
    .limit(1);

  if (!existing || existing.windowResetAt <= now) {
    const nextReset = new Date(now.getTime() + windowSeconds * 1000);
    await db
      .insert(rateLimits)
      .values({
        key,
        count: 1,
        windowResetAt: nextReset,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: { count: 1, windowResetAt: nextReset, updatedAt: now },
      });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      retryAfterSeconds: windowSeconds,
    };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.windowResetAt.getTime() - now.getTime()) / 1000)
    );
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  const nextCount = existing.count + 1;
  await db
    .update(rateLimits)
    .set({ count: nextCount, updatedAt: now })
    .where(eq(rateLimits.key, key));

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - nextCount),
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((existing.windowResetAt.getTime() - now.getTime()) / 1000)
    ),
  };
}

export async function isIpBlocked(ipAddress: string): Promise<{
  blocked: boolean;
  reason?: string;
}> {
  const db = await getDb();
  const now = new Date();
  const rules = await db
    .select()
    .from(ipRules)
    .where(
      and(
        eq(ipRules.ipAddress, ipAddress),
        or(isNull(ipRules.expiresAt), gt(ipRules.expiresAt, now))
      )
    );

  const allowRule = rules.find((r) => r.action === 'allow' && !r.dryRun);
  if (allowRule) return { blocked: false };

  const blockRule = rules.find((r) => r.action === 'block' && !r.dryRun);
  if (blockRule) return { blocked: true, reason: blockRule.reason };

  return { blocked: false };
}

export async function recordSecurityEvent(input: {
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  sourceIp: string;
  actor: string;
  detail: string;
  mitigated?: boolean;
}) {
  const db = await getDb();
  await db.insert(securityEvents).values({
    type: input.type,
    severity: input.severity,
    sourceIp: input.sourceIp,
    actor: input.actor,
    detail: input.detail,
    mitigated: Boolean(input.mitigated),
  });
}
