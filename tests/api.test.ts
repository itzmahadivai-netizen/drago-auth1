// @vitest-environment node
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { app } from '../server/app';

function extractCookie(setCookieHeader: string | null): string {
  if (!setCookieHeader) return '';
  return setCookieHeader.split(';')[0];
}

describe('Real-Time Backend API Integration (PostgreSQL + Hono)', () => {
  let ownerToken = '';
  let ownerCookie = '';
  let recoveryCodes: string[] = [];
  let appUuid = '';
  let publicAppId = '';
  let generatedKey = '';

  it('GET /api/health confirms PostgreSQL connectivity', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.db).toBe(true);
  });

  it('registers the first user as OWNER with Argon2id and 8 recovery codes', async () => {
    const res = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'drago_owner',
        email: 'owner@dragoauth.test',
        password: 'OwnerPassword!2026',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.user.role).toBe('OWNER');
    expect(body.accessToken).toBeTruthy();
    expect(body.recoveryCodes).toHaveLength(8);
    ownerToken = body.accessToken;
    ownerCookie = extractCookie(res.headers.get('set-cookie'));
    recoveryCodes = body.recoveryCodes;
  });

  it('rejects duplicate username/email registration', async () => {
    const res = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'DRAGO_OWNER',
        email: 'other@dragoauth.test',
        password: 'AnotherPassword!2026',
      }),
    });
    expect(res.status).toBe(409);
  });

  it('registers a normal USER and blocks them from admin routes (RBAC)', async () => {
    const res = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'regular_user',
        email: 'user@dragoauth.test',
        password: 'RegularPassword!2026',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.user.role).toBe('USER');

    const adminAttempt = await app.request('/api/admin/overview', {
      headers: { Authorization: `Bearer ${body.accessToken}` },
    });
    expect(adminAttempt.status).toBe(403);
  });

  it('rotates refresh token and detects token reuse', async () => {
    const refresh1 = await app.request('/api/auth/refresh', {
      method: 'POST',
      headers: { Cookie: ownerCookie },
    });
    expect(refresh1.status).toBe(200);
    const body1 = await refresh1.json();
    expect(body1.accessToken).toBeTruthy();
    const nextCookie = extractCookie(refresh1.headers.get('set-cookie'));
    expect(nextCookie).not.toBe(ownerCookie);

    // Reusing old cookie must fail and revoke family
    const reuseAttempt = await app.request('/api/auth/refresh', {
      method: 'POST',
      headers: { Cookie: ownerCookie },
    });
    expect(reuseAttempt.status).toBe(401);

    // Family was revoked so nextCookie is now also invalidated
    const revokedCheck = await app.request('/api/auth/refresh', {
      method: 'POST',
      headers: { Cookie: nextCookie },
    });
    expect(revokedCheck.status).toBe(401);

    // Log back in cleanly as OWNER
    const loginRes = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'drago_owner',
        password: 'OwnerPassword!2026',
      }),
    });
    expect(loginRes.status).toBe(200);
    const loginBody = await loginRes.json();
    ownerToken = loginBody.accessToken;
    ownerCookie = extractCookie(loginRes.headers.get('set-cookie'));
  });

  it('creates an application with credentials and creates users with any length username/password', async () => {
    const appRes = await app.request('/api/admin/applications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        name: 'Drago Pro Client',
        version: '2.0.0',
        hwidLock: true,
        maxDevices: 2,
      }),
    });
    expect(appRes.status).toBe(201);
    const appBody = await appRes.json();
    appUuid = appBody.application.id;
    publicAppId = appBody.application.appId;
    expect(appBody.credentials.appSecret.startsWith('drg_sec_')).toBe(true);

    // Fetch credentials endpoint
    const credRes = await app.request(`/api/admin/applications/${appUuid}/credentials`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(credRes.status).toBe(200);
    const credBody = await credRes.json();
    expect(credBody.credentials.appSecret).toBe(appBody.credentials.appSecret);

    // Rotate secret
    const rotRes = await app.request(
      `/api/admin/applications/${appUuid}/credentials/rotate`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
      }
    );
    expect(rotRes.status).toBe(200);
    const rotBody = await rotRes.json();
    expect(rotBody.credentials.appSecret).not.toBe(appBody.credentials.appSecret);

    // Create user with short 1-char username and 1-char password (no length limits)
    const shortUser = await app.request('/api/admin/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        username: 'a',
        password: '1',
        appId: appUuid,
        duration: { mode: 'hours', amount: 12 },
      }),
    });
    expect(shortUser.status).toBe(201);
    const hoursBody = await shortUser.json();
    expect(hoursBody.user.expiresAt).toBeTruthy();

    // Extend user by 1 Year
    const extendRes = await app.request(`/api/admin/users/${hoursBody.user.id}/extend`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ duration: { mode: 'years', amount: 1 } }),
    });
    expect(extendRes.status).toBe(200);
    const extendedBody = await extendRes.json();
    expect(new Date(extendedBody.user.expiresAt).getTime()).toBeGreaterThan(
      Date.now() + 360 * 86400 * 1000
    );
  });

  it('generates hashed license key, initializes SDK session, activates key, and blocks replay nonce', async () => {
    const licRes = await app.request('/api/admin/licenses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        appId: appUuid,
        type: 'subscription',
        count: 1,
        prefix: 'DRAGO',
        maxDevices: 1,
        duration: { mode: 'days', amount: 30 },
      }),
    });
    expect(licRes.status).toBe(201);
    const licBody = await licRes.json();
    generatedKey = licBody.plaintextKeys[0];
    expect(generatedKey.startsWith('DRAGO-')).toBe(true);

    // Wrong appSecret must fail
    const badInit = await app.request('/api/v1/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appId: publicAppId, appSecret: 'drg_sec_wrongsecretvalue' }),
    });
    expect(badInit.status).toBe(401);

    // SDK init
    const initRes = await app.request('/api/v1/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appId: publicAppId }),
    });
    expect(initRes.status).toBe(200);
    const initBody = await initRes.json();
    const { sessionId, sessionKey } = initBody.data;
    expect(initBody.signature).toBeTruthy();

    // Activate license with HMAC signature
    const timestamp = Math.floor(Date.now() / 1000);
    const nonce = crypto.randomBytes(12).toString('hex');
    const hwid = 'HWID-TEST-MACHINE-001';
    const sig = crypto
      .createHmac('sha256', sessionKey)
      .update(`${timestamp}.${nonce}.${generatedKey}:${hwid}`)
      .digest('hex');

    const activateRes = await app.request('/api/v1/license', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        timestamp,
        nonce,
        signature: sig,
        key: generatedKey,
        hwid,
      }),
    });
    expect(activateRes.status).toBe(200);
    const activateBody = await activateRes.json();
    expect(activateBody.data.verified).toBe(true);

    // Replay same nonce must fail
    const replayRes = await app.request('/api/v1/license', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        timestamp,
        nonce,
        signature: sig,
        key: generatedKey,
        hwid,
      }),
    });
    expect(replayRes.status).toBe(401);
  });

  it('resets password via single-use recovery code', async () => {
    const code = recoveryCodes[0];
    const resetRes = await app.request('/api/auth/recovery-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'drago_owner',
        recoveryCode: code,
        password: 'NewOwnerPassword!2026',
      }),
    });
    expect(resetRes.status).toBe(200);

    // Reuse same code fails
    const reuseCodeRes = await app.request('/api/auth/recovery-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'drago_owner',
        recoveryCode: code,
        password: 'AnotherPassword!2026',
      }),
    });
    expect(reuseCodeRes.status).toBe(400);
  });
});
