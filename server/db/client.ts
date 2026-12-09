import { neon } from '@neondatabase/serverless';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-http';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import * as schema from './schema.js';
import { sql } from 'drizzle-orm';

export type DragoDb = ReturnType<typeof drizzlePglite<typeof schema>>;

let cachedDb: DragoDb | null = null;
let cachedPgLite: PGlite | null = null;
let initializedPromise: Promise<void> | null = null;

function createPgliteInstance(): PGlite {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) {
    return new PGlite();
  }
  const dataDir = process.env.PGLITE_DATA_DIR || '/tmp/drago-auth-pgdata';
  return new PGlite(dataDir);
}

export async function getDb(): Promise<DragoDb> {
  if (cachedDb) {
    if (initializedPromise) await initializedPromise;
    return cachedDb;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const sql = neon(databaseUrl);
    // Cast aligns neon-http drizzle instance with shared PgDatabase query API
    cachedDb = drizzleNeon(sql, { schema }) as unknown as DragoDb;
    return cachedDb;
  }

  // Never silently use ephemeral /tmp storage in production/serverless deployments.
  if (process.env.NODE_ENV === 'production') {
    throw new Error('DATABASE_URL is required in production. Configure a Neon PostgreSQL connection string.');
  }

  // Local PostgreSQL fallback via PGlite for development and tests only.
  if (!cachedPgLite) {
    cachedPgLite = createPgliteInstance();
  }
  const localDb = drizzlePglite(cachedPgLite, { schema });
  cachedDb = localDb;

  if (!initializedPromise) {
    initializedPromise = ensurePgliteTables(cachedPgLite);
  }
  await initializedPromise;
  return cachedDb;
}

export async function checkDbConnectivity(): Promise<{
  ok: boolean;
  driver: 'neon' | 'pglite';
  latencyMs: number;
}> {
  const start = Date.now();
  const db = await getDb();
  await db.execute(sql`SELECT 1`);
  return {
    ok: true,
    driver: process.env.DATABASE_URL?.trim() ? 'neon' : 'pglite',
    latencyMs: Date.now() - start,
  };
}

export function normalizePagination(input: { page?: number; pageSize?: number }) {
  const page = Math.max(1, Number(input.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(input.pageSize) || 20));
  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
  };
}

async function ensurePgliteTables(pg: PGlite): Promise<void> {
  await pg.exec(`
    DO $$ BEGIN
      CREATE TYPE user_role AS ENUM ('OWNER', 'ADMIN', 'MODERATOR', 'USER');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    DO $$ BEGIN
      CREATE TYPE user_status AS ENUM ('active', 'suspended', 'banned');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    DO $$ BEGIN
      CREATE TYPE license_status AS ENUM ('unused', 'active', 'suspended', 'banned', 'revoked', 'expired');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    DO $$ BEGIN
      CREATE TYPE license_type AS ENUM ('trial', 'subscription', 'lifetime');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    DO $$ BEGIN
      CREATE TYPE ip_rule_action AS ENUM ('allow', 'block');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    DO $$ BEGIN
      CREATE TYPE security_severity AS ENUM ('low', 'medium', 'high', 'critical');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    CREATE TABLE IF NOT EXISTS applications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id TEXT NOT NULL,
      name TEXT NOT NULL,
      version TEXT NOT NULL DEFAULT '1.0.0',
      hwid_lock BOOLEAN NOT NULL DEFAULT true,
      max_devices INTEGER NOT NULL DEFAULT 1,
      trial_days INTEGER NOT NULL DEFAULT 0,
      enabled BOOLEAN NOT NULL DEFAULT true,
      update_url TEXT,
      hwid_reset_cooldown_hours INTEGER NOT NULL DEFAULT 72,
      max_hwid_resets INTEGER NOT NULL DEFAULT 3,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS applications_app_id_uidx ON applications(app_id);

    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      username TEXT NOT NULL,
      username_lower TEXT NOT NULL,
      email TEXT,
      email_lower TEXT,
      password_hash TEXT NOT NULL,
      role user_role NOT NULL DEFAULT 'USER',
      permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
      status user_status NOT NULL DEFAULT 'active',
      must_change_password BOOLEAN NOT NULL DEFAULT false,
      app_id UUID REFERENCES applications(id) ON DELETE SET NULL,
      expires_at TIMESTAMPTZ,
      subscription_level INTEGER NOT NULL DEFAULT 1,
      note TEXT,
      failed_login_count INTEGER NOT NULL DEFAULT 0,
      locked_until TIMESTAMPTZ,
      last_login_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_uidx ON users(username_lower);
    CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uidx ON users(email_lower);

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS password_reset_tokens_hash_uidx ON password_reset_tokens(token_hash);

    CREATE TABLE IF NOT EXISTS recovery_codes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS recovery_codes_hash_uidx ON recovery_codes(code_hash);

    CREATE TABLE IF NOT EXISTS sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      family_id UUID NOT NULL,
      token_hash TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      user_agent TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ,
      rotated_at TIMESTAMPTZ,
      last_active_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS sessions_token_hash_uidx ON sessions(token_hash);

    CREATE TABLE IF NOT EXISTS login_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      username_attempt TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      user_agent TEXT NOT NULL,
      success BOOLEAN NOT NULL,
      reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      level INTEGER NOT NULL DEFAULT 1,
      duration_days INTEGER NOT NULL DEFAULT 30,
      max_devices INTEGER NOT NULL DEFAULT 1,
      price_label TEXT NOT NULL DEFAULT '$0',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS licenses (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      plan_id UUID REFERENCES subscription_plans(id) ON DELETE SET NULL,
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      key_hash TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      type license_type NOT NULL DEFAULT 'subscription',
      status license_status NOT NULL DEFAULT 'unused',
      duration_seconds INTEGER,
      max_devices INTEGER NOT NULL DEFAULT 1,
      hwid_reset_count INTEGER NOT NULL DEFAULT 0,
      last_hwid_reset_at TIMESTAMPTZ,
      activated_at TIMESTAMPTZ,
      expires_at TIMESTAMPTZ,
      note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS licenses_key_hash_uidx ON licenses(key_hash);

    CREATE TABLE IF NOT EXISTS user_subscriptions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      plan_id UUID REFERENCES subscription_plans(id) ON DELETE SET NULL,
      level INTEGER NOT NULL DEFAULT 1,
      expires_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS devices (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      license_id UUID REFERENCES licenses(id) ON DELETE CASCADE,
      hwid_hash TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT 'Device',
      ip_address TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'bound',
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS app_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      session_key_hash TEXT NOT NULL,
      session_key_encrypted TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS app_users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      hwid_hash TEXT,
      expires_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS app_users_app_user_uidx ON app_users(app_id, user_id);

    CREATE TABLE IF NOT EXISTS announcements (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id UUID REFERENCES applications(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'normal',
      author_id UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS app_variables (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'global',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS api_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id UUID REFERENCES applications(id) ON DELETE SET NULL,
      app_name TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      method TEXT NOT NULL DEFAULT 'POST',
      status_code INTEGER NOT NULL,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      ip_address TEXT NOT NULL,
      outcome TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS api_credentials (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      key_prefix TEXT NOT NULL,
      secret_hash TEXT NOT NULL,
      encrypted_secret TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    ALTER TABLE api_credentials ADD COLUMN IF NOT EXISTS encrypted_secret TEXT;
    CREATE UNIQUE INDEX IF NOT EXISTS api_credentials_hash_uidx ON api_credentials(secret_hash);

    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      window_reset_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS used_nonces (
      nonce TEXT PRIMARY KEY,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ip_rules (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      ip_address TEXT NOT NULL,
      action ip_rule_action NOT NULL,
      reason TEXT NOT NULL,
      dry_run BOOLEAN NOT NULL DEFAULT false,
      expires_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS security_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      type TEXT NOT NULL,
      severity security_severity NOT NULL DEFAULT 'medium',
      source_ip TEXT NOT NULL,
      actor TEXT NOT NULL,
      detail TEXT NOT NULL,
      mitigated BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}
