import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', [
  'OWNER',
  'ADMIN',
  'MODERATOR',
  'USER',
]);

export const userStatusEnum = pgEnum('user_status', [
  'active',
  'suspended',
  'banned',
]);

export const licenseStatusEnum = pgEnum('license_status', [
  'unused',
  'active',
  'suspended',
  'banned',
  'revoked',
  'expired',
]);

export const licenseTypeEnum = pgEnum('license_type', [
  'trial',
  'subscription',
  'lifetime',
]);

export const ipRuleActionEnum = pgEnum('ip_rule_action', ['allow', 'block']);

export const securitySeverityEnum = pgEnum('security_severity', [
  'low',
  'medium',
  'high',
  'critical',
]);

export const applications = pgTable(
  'applications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appId: text('app_id').notNull(),
    name: text('name').notNull(),
    version: text('version').notNull().default('1.0.0'),
    hwidLock: boolean('hwid_lock').notNull().default(true),
    maxDevices: integer('max_devices').notNull().default(1),
    trialDays: integer('trial_days').notNull().default(0),
    enabled: boolean('enabled').notNull().default(true),
    updateUrl: text('update_url'),
    hwidResetCooldownHours: integer('hwid_reset_cooldown_hours').notNull().default(72),
    maxHwidResets: integer('max_hwid_resets').notNull().default(3),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('applications_app_id_uidx').on(table.appId),
    index('applications_enabled_idx').on(table.enabled),
  ]
);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    username: text('username').notNull(),
    usernameLower: text('username_lower').notNull(),
    email: text('email'),
    emailLower: text('email_lower'),
    passwordHash: text('password_hash').notNull(),
    role: userRoleEnum('role').notNull().default('USER'),
    permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
    status: userStatusEnum('status').notNull().default('active'),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    appId: uuid('app_id').references(() => applications.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    subscriptionLevel: integer('subscription_level').notNull().default(1),
    note: text('note'),
    failedLoginCount: integer('failed_login_count').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_username_lower_uidx').on(table.usernameLower),
    uniqueIndex('users_email_lower_uidx').on(table.emailLower),
    index('users_role_idx').on(table.role),
    index('users_status_idx').on(table.status),
    index('users_app_id_idx').on(table.appId),
    index('users_created_at_idx').on(table.createdAt),
  ]
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('password_reset_tokens_hash_uidx').on(table.tokenHash),
    index('password_reset_tokens_user_idx').on(table.userId),
  ]
);

export const recoveryCodes = pgTable(
  'recovery_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('recovery_codes_user_idx').on(table.userId),
    uniqueIndex('recovery_codes_hash_uidx').on(table.codeHash),
  ]
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    ipAddress: text('ip_address').notNull(),
    userAgent: text('user_agent').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    rotatedAt: timestamp('rotated_at', { withTimezone: true }),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_uidx').on(table.tokenHash),
    index('sessions_user_idx').on(table.userId),
    index('sessions_family_idx').on(table.familyId),
  ]
);

export const loginHistory = pgTable(
  'login_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    usernameAttempt: text('username_attempt').notNull(),
    ipAddress: text('ip_address').notNull(),
    userAgent: text('user_agent').notNull(),
    success: boolean('success').notNull(),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('login_history_user_idx').on(table.userId),
    index('login_history_created_idx').on(table.createdAt),
  ]
);

export const subscriptionPlans = pgTable(
  'subscription_plans',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appId: uuid('app_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    level: integer('level').notNull().default(1),
    durationDays: integer('duration_days').notNull().default(30),
    maxDevices: integer('max_devices').notNull().default(1),
    priceLabel: text('price_label').notNull().default('$0'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('subscription_plans_app_idx').on(table.appId)]
);

export const licenses = pgTable(
  'licenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appId: uuid('app_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    planId: uuid('plan_id').references(() => subscriptionPlans.id, { onDelete: 'set null' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    keyHash: text('key_hash').notNull(),
    keyPrefix: text('key_prefix').notNull(),
    type: licenseTypeEnum('type').notNull().default('subscription'),
    status: licenseStatusEnum('status').notNull().default('unused'),
    durationSeconds: integer('duration_seconds'),
    maxDevices: integer('max_devices').notNull().default(1),
    hwidResetCount: integer('hwid_reset_count').notNull().default(0),
    lastHwidResetAt: timestamp('last_hwid_reset_at', { withTimezone: true }),
    activatedAt: timestamp('activated_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('licenses_key_hash_uidx').on(table.keyHash),
    index('licenses_app_status_idx').on(table.appId, table.status),
    index('licenses_user_idx').on(table.userId),
    index('licenses_created_idx').on(table.createdAt),
  ]
);

export const userSubscriptions = pgTable(
  'user_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    appId: uuid('app_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    planId: uuid('plan_id').references(() => subscriptionPlans.id, { onDelete: 'set null' }),
    level: integer('level').notNull().default(1),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('user_subscriptions_user_app_idx').on(table.userId, table.appId)]
);

export const devices = pgTable(
  'devices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appId: uuid('app_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    licenseId: uuid('license_id').references(() => licenses.id, { onDelete: 'cascade' }),
    hwidHash: text('hwid_hash').notNull(),
    label: text('label').notNull().default('Device'),
    ipAddress: text('ip_address').notNull(),
    status: text('status').notNull().default('bound'),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('devices_hwid_idx').on(table.hwidHash),
    index('devices_license_idx').on(table.licenseId),
    index('devices_user_idx').on(table.userId),
  ]
);

export const appSessions = pgTable(
  'app_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appId: uuid('app_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    sessionKeyHash: text('session_key_hash').notNull(),
    sessionKeyEncrypted: text('session_key_encrypted').notNull(),
    ipAddress: text('ip_address').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('app_sessions_app_idx').on(table.appId)]
);

export const appUsers = pgTable(
  'app_users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appId: uuid('app_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    hwidHash: text('hwid_hash'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('app_users_app_user_uidx').on(table.appId, table.userId)]
);

export const announcements = pgTable(
  'announcements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appId: uuid('app_id').references(() => applications.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    priority: text('priority').notNull().default('normal'),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('announcements_created_idx').on(table.createdAt)]
);

export const appVariables = pgTable(
  'app_variables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appId: uuid('app_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    value: text('value').notNull(),
    scope: text('scope').notNull().default('global'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('app_variables_app_key_idx').on(table.appId, table.key)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorUsername: text('actor_username').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    target: text('target').notNull(),
    ipAddress: text('ip_address').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)]
);

export const apiLogs = pgTable(
  'api_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appId: uuid('app_id').references(() => applications.id, { onDelete: 'set null' }),
    appName: text('app_name').notNull(),
    endpoint: text('endpoint').notNull(),
    method: text('method').notNull().default('POST'),
    statusCode: integer('status_code').notNull(),
    latencyMs: integer('latency_ms').notNull().default(0),
    ipAddress: text('ip_address').notNull(),
    outcome: text('outcome').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('api_logs_created_idx').on(table.createdAt)]
);

export const apiCredentials = pgTable(
  'api_credentials',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appId: uuid('app_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    keyPrefix: text('key_prefix').notNull(),
    secretHash: text('secret_hash').notNull(),
    encryptedSecret: text('encrypted_secret'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('api_credentials_hash_uidx').on(table.secretHash)]
);

export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').primaryKey(),
    count: integer('count').notNull().default(0),
    windowResetAt: timestamp('window_reset_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('rate_limits_reset_idx').on(table.windowResetAt)]
);

export const usedNonces = pgTable(
  'used_nonces',
  {
    nonce: text('nonce').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('used_nonces_expires_idx').on(table.expiresAt)]
);

export const ipRules = pgTable(
  'ip_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ipAddress: text('ip_address').notNull(),
    action: ipRuleActionEnum('action').notNull(),
    reason: text('reason').notNull(),
    dryRun: boolean('dry_run').notNull().default(false),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('ip_rules_ip_idx').on(table.ipAddress),
    index('ip_rules_expires_idx').on(table.expiresAt),
  ]
);

export const securityEvents = pgTable(
  'security_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    type: text('type').notNull(),
    severity: securitySeverityEnum('severity').notNull().default('medium'),
    sourceIp: text('source_ip').notNull(),
    actor: text('actor').notNull(),
    detail: text('detail').notNull(),
    mitigated: boolean('mitigated').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('security_events_created_idx').on(table.createdAt)]
);

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
