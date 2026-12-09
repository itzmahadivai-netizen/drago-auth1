export type UserRole = 'OWNER' | 'ADMIN' | 'MODERATOR' | 'USER';

export type LicenseStatus =
  | 'unused'
  | 'active'
  | 'suspended'
  | 'banned'
  | 'revoked'
  | 'expired';

export type LicenseType = 'trial' | 'subscription' | 'lifetime';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

export interface MockApplication {
  id: string;
  appId: string;
  name: string;
  version: string;
  hwidLock: boolean;
  maxDevices: number;
  trialDays: number;
  enabled: boolean;
  activeUsers: number;
  activeLicenses: number;
  createdAt: string;
}

export interface MockLicense {
  id: string;
  keyPrefix: string;
  appName: string;
  type: LicenseType;
  status: LicenseStatus;
  assignedUser: string | null;
  devicesUsed: number;
  maxDevices: number;
  expiresAt: string | null;
  note: string;
  createdAt: string;
}

export interface MockUser {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  status: 'active' | 'suspended' | 'banned';
  appName: string;
  devicesCount: number;
  lastLoginAt: string;
  createdAt: string;
}

export interface MockSubscriptionPlan {
  id: string;
  name: string;
  appName: string;
  level: number;
  durationDays: number;
  maxDevices: number;
  activeSubscribers: number;
  priceLabel: string;
}

export interface MockDevice {
  id: string;
  hwidHash: string;
  label: string;
  username: string;
  appName: string;
  ipAddress: string;
  lastSeenAt: string;
  status: 'bound' | 'reset_pending' | 'blocked';
}

export interface MockApiLog {
  id: string;
  endpoint: string;
  method: 'POST' | 'GET';
  appName: string;
  statusCode: number;
  latencyMs: number;
  ipAddress: string;
  timestamp: string;
  outcome: 'verified' | 'rejected' | 'rate_limited';
}

export interface MockSecurityEvent {
  id: string;
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  sourceIp: string;
  actor: string;
  detail: string;
  occurredAt: string;
  mitigated: boolean;
}

export interface MockAnnouncement {
  id: string;
  title: string;
  appName: string;
  priority: 'normal' | 'important' | 'urgent';
  body: string;
  publishedAt: string;
  author: string;
}

export interface MockAppVariable {
  id: string;
  key: string;
  valuePreview: string;
  scope: 'global' | 'per_user';
  appName: string;
  targetUser: string | null;
  updatedAt: string;
}

export interface MockAuditLog {
  id: string;
  actor: string;
  actorRole: UserRole;
  action: string;
  target: string;
  ipAddress: string;
  timestamp: string;
}

export interface MockSession {
  id: string;
  device: string;
  userAgent: string;
  ipAddress: string;
  location: string;
  current: boolean;
  lastActiveAt: string;
}
