import crypto from 'node:crypto';
import { hash as argon2Hash } from '@node-rs/argon2';
import { eq } from 'drizzle-orm';
import { getDb } from './client.js';
import { settings, users } from './schema.js';

export const ALL_ADMIN_PERMISSIONS = [
  'apps.manage',
  'licenses.create',
  'licenses.ban',
  'users.ban',
  'users.reset_password',
  'logs.view',
  'security.manage',
  'announcements.manage',
  'variables.manage',
  'admins.manage',
  'settings.manage',
] as const;

export async function ensureOwnerFromEnv(): Promise<{
  seeded: boolean;
  ownerUsername?: string;
}> {
  const db = await getDb();
  const existingOwner = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, 'OWNER'))
    .limit(1);

  if (existingOwner.length > 0) {
    return { seeded: false };
  }

  const ownerUsername = process.env.OWNER_USERNAME?.trim();
  const ownerEmail = process.env.OWNER_EMAIL?.trim();
  const ownerPassword = process.env.OWNER_PASSWORD;

  if (!ownerUsername || !ownerEmail || !ownerPassword || ownerPassword.length < 10) {
    return { seeded: false };
  }

  const passwordHash = await argon2Hash(ownerPassword, {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await db.insert(users).values({
    username: ownerUsername,
    usernameLower: ownerUsername.toLowerCase(),
    email: ownerEmail,
    emailLower: ownerEmail.toLowerCase(),
    passwordHash,
    role: 'OWNER',
    permissions: [...ALL_ADMIN_PERMISSIONS],
    status: 'active',
  });

  await db
    .insert(settings)
    .values({
      key: 'system',
      value: {
        siteName: 'DRAGO AUTH',
        registrationOpen: true,
        skewSeconds: 30,
        rateLimitPerMin: 60,
        dryRunFirewall: false,
      },
    })
    .onConflictDoNothing();

  return { seeded: true, ownerUsername };
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function generateRandomTokenHex(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}
