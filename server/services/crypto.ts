import crypto from 'node:crypto';
import { hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';
import { SignJWT, jwtVerify } from 'jose';
import type { UserRole } from '../../src/types/index.js';

// Precomputed dummy Argon2id hash for constant-time unknown-user defense
let dummyHashCache: string | null = null;

// Ephemeral fallback secret for local dev only when env vars are unset
const ephemeralJwtSecret = crypto.randomBytes(32);

function getJwtSecretBytes(): Uint8Array {
  const configured = process.env.JWT_ACCESS_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return new TextEncoder().encode(configured);
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_ACCESS_SECRET is required in production and must be at least 32 characters.');
  }
  return ephemeralJwtSecret;
}

export async function hashPassword(password: string): Promise<string> {
  return argon2Hash(password, {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(
  storedHash: string,
  candidate: string
): Promise<boolean> {
  try {
    return await argon2Verify(storedHash, candidate);
  } catch {
    return false;
  }
}

export async function verifyDummyPassword(candidate: string): Promise<void> {
  if (!dummyHashCache) {
    dummyHashCache = await hashPassword('drago_dummy_constant_time_defense_value');
  }
  await verifyPassword(dummyHashCache, candidate);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateRandomHex(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateRecoveryCodeBatch(count = 8): {
  plaintext: string[];
  hashes: string[];
} {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const plaintext: string[] = [];
  const hashes: string[] = [];

  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let part1 = '';
    let part2 = '';
    for (let j = 0; j < 4; j++) {
      part1 += alphabet[bytes[j] % alphabet.length];
      part2 += alphabet[bytes[j + 4] % alphabet.length];
    }
    const code = `DRG-${part1}-${part2}`;
    plaintext.push(code);
    hashes.push(sha256Hex(code.toUpperCase()));
  }
  return { plaintext, hashes };
}

export function generateLicenseKeyString(prefix = 'DRAGO'): {
  plaintext: string;
  hash: string;
  keyPrefix: string;
} {
  const cleanPrefix =
    prefix
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 10) || 'DRAGO';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const segments: string[] = [];
  for (let s = 0; s < 4; s++) {
    const buf = crypto.randomBytes(5);
    let seg = '';
    for (let i = 0; i < 5; i++) {
      seg += alphabet[buf[i] % alphabet.length];
    }
    segments.push(seg);
  }
  const plaintext = `${cleanPrefix}-${segments.join('-')}`;
  const keyPrefix = `${cleanPrefix}-${segments[0]}-•••••-•••••-${segments[3]}`;
  return {
    plaintext,
    hash: sha256Hex(plaintext),
    keyPrefix,
  };
}

function getCredentialVaultKey(): Buffer {
  const configured = process.env.SESSION_SIGNING_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return crypto.createHash('sha256').update(configured, 'utf8').digest();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SIGNING_SECRET is required in production and must be at least 32 characters.');
  }
  const seed = configured || process.env.JWT_ACCESS_SECRET?.trim() || 'drago-auth-local-dev-credential-vault-key';
  return crypto.createHash('sha256').update(seed, 'utf8').digest();
}

export function generateAppSecret(): {
  plaintext: string;
  hash: string;
  keyPrefix: string;
  encrypted: string;
} {
  const plaintext = `drg_sec_${crypto.randomBytes(24).toString('hex')}`;
  const keyPrefix = `${plaintext.slice(0, 14)}••••${plaintext.slice(-4)}`;
  return {
    plaintext,
    hash: sha256Hex(plaintext),
    keyPrefix,
    encrypted: encryptAppSecret(plaintext),
  };
}

export function encryptAppSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getCredentialVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decryptAppSecret(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const parts = payload.split('.');
  if (parts.length !== 3) return null;
  try {
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getCredentialVaultKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export interface AccessTokenClaims {
  sub: string;
  username: string;
  role: UserRole;
  permissions: string[];
  sessionId: string;
}

export async function signAccessToken(claims: AccessTokenClaims): Promise<string> {
  return new SignJWT({
    username: claims.username,
    role: claims.role,
    permissions: claims.permissions,
    sid: claims.sessionId,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(getJwtSecretBytes());
}

export async function verifyAccessToken(
  token: string
): Promise<AccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes());
    if (!payload.sub || typeof payload.username !== 'string') return null;
    return {
      sub: payload.sub,
      username: payload.username,
      role: (payload.role as UserRole) || 'USER',
      permissions: Array.isArray(payload.permissions)
        ? (payload.permissions as string[])
        : [],
      sessionId: typeof payload.sid === 'string' ? payload.sid : '',
    };
  } catch {
    return null;
  }
}

export type DurationInput =
  | { mode: 'lifetime' }
  | { mode: 'hours'; amount: number }
  | { mode: 'days'; amount: number }
  | { mode: 'months'; amount: number }
  | { mode: 'years'; amount: number }
  | {
      mode: 'custom';
      years?: number;
      days?: number;
      hours?: number;
      minutes?: number;
    }
  | { mode: 'exact'; exactDateTime: string };

export function resolveExpiryFromDuration(
  input: DurationInput,
  baseDate = new Date()
): { expiresAt: Date | null; durationSeconds: number | null } {
  if (input.mode === 'lifetime') {
    return { expiresAt: null, durationSeconds: null };
  }

  if (input.mode === 'exact') {
    const parsed = new Date(input.exactDateTime);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error('Invalid exact date/time format.');
    }
    const diffSec = Math.floor((parsed.getTime() - baseDate.getTime()) / 1000);
    if (diffSec <= 0) {
      throw new Error('Exact expiration date & time must be in the future.');
    }
    return { expiresAt: parsed, durationSeconds: diffSec };
  }

  let totalSeconds = 0;
  if (input.mode === 'hours') {
    totalSeconds = Math.max(1, Math.floor(input.amount)) * 3600;
  } else if (input.mode === 'days') {
    totalSeconds = Math.max(1, Math.floor(input.amount)) * 86400;
  } else if (input.mode === 'months') {
    totalSeconds = Math.max(1, Math.floor(input.amount)) * 30 * 86400;
  } else if (input.mode === 'years') {
    totalSeconds = Math.max(1, Math.floor(input.amount)) * 365 * 86400;
  } else if (input.mode === 'custom') {
    const y = Math.max(0, Math.floor(input.years ?? 0));
    const d = Math.max(0, Math.floor(input.days ?? 0));
    const h = Math.max(0, Math.floor(input.hours ?? 0));
    const m = Math.max(0, Math.floor(input.minutes ?? 0));
    totalSeconds = y * 365 * 86400 + d * 86400 + h * 3600 + m * 60;
    if (totalSeconds <= 0) {
      throw new Error('Custom duration must be greater than 0 minutes.');
    }
  }

  return {
    expiresAt: new Date(baseDate.getTime() + totalSeconds * 1000),
    durationSeconds: totalSeconds,
  };
}
