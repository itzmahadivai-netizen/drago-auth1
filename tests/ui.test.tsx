import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '@/src/context/AuthContext';
import { ToastProvider } from '@/src/context/ToastContext';
import { DurationBuilder } from '@/src/components/common/DurationBuilder';
import { LoginPage } from '@/src/pages/auth/LoginPage';
import { HomePage } from '@/src/pages/public/HomePage';
import { DataTable, type ColumnDef } from '@/src/components/ui/DataTable';
import { formatRemainingTime, previewExpiryDate } from '@/src/lib/duration';
import {
  loginFormSchema,
  passwordSchema,
  registerFormSchema,
  usernameSchema,
} from '@/src/lib/validation';

import {
  buildLanguageBundle,
  LANGUAGE_META,
} from '@/src/lib/sdkExamples';

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

describe('Validation & Duration Utilities', () => {
  it('allows any non-empty username and password without length limits', () => {
    expect(usernameSchema.safeParse('').success).toBe(false);
    expect(usernameSchema.safeParse('a').success).toBe(true);
    expect(usernameSchema.safeParse('drago_owner.01').success).toBe(true);
    expect(passwordSchema.safeParse('').success).toBe(false);
    expect(passwordSchema.safeParse('1').success).toBe(true);
    expect(passwordSchema.safeParse('password123').success).toBe(true);
    expect(
      registerFormSchema.safeParse({
        username: 'x',
        email: 'kuro@example.org',
        password: '1',
        confirmPassword: '2',
      }).success
    ).toBe(false);
    expect(
      loginFormSchema.safeParse({ username: 'x', password: '1' }).success
    ).toBe(true);
  });

  it('builds Console, Form, and Website examples for all 8 languages with injected credentials', () => {
    const creds = {
      appName: 'DragoApp',
      appId: 'drg_live_test123',
      appSecret: 'drg_sec_secret999',
      version: '2.1.0',
      apiBaseUrl: 'https://example.com/api/v1',
    };
    expect(LANGUAGE_META).toHaveLength(8);
    for (const lang of LANGUAGE_META) {
      const bundle = buildLanguageBundle(lang.id, creds);
      expect(bundle.sdkCode.length).toBeGreaterThan(100);
      expect(bundle.examples.console.code).toContain(creds.appId);
      expect(bundle.examples.form.code).toContain(creds.appName);
      expect(bundle.examples.website.code).toContain(creds.apiBaseUrl);
    }
  });

  it('computes expiry previews for hours, days, years, and lifetime', () => {
    const h = previewExpiryDate({ mode: 'hours', amount: 12 })!;
    const d = previewExpiryDate({ mode: 'days', amount: 7 })!;
    const y = previewExpiryDate({ mode: 'years', amount: 1 })!;
    expect(h.getTime()).toBeGreaterThan(Date.now() + 11 * 3600 * 1000);
    expect(d.getTime()).toBeGreaterThan(Date.now() + 6 * 86400 * 1000);
    expect(y.getTime()).toBeGreaterThan(Date.now() + 360 * 86400 * 1000);
    expect(previewExpiryDate({ mode: 'lifetime' })).toBeNull();
  });

  it('formats live remaining countdown strings', () => {
    const now = Date.now();
    expect(formatRemainingTime(null, now).label).toBe('Lifetime');
    expect(formatRemainingTime(new Date(now - 5000).toISOString(), now).label).toBe(
      'Expired'
    );
    const future = new Date(now + (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000).toISOString();
    expect(formatRemainingTime(future, now).label).toBe('2d 03h 04m 05s');
  });
});

describe('UI Components & Pages', () => {
  it('renders Homepage with DRAGO AUTH branding', () => {
    renderWithProviders(<HomePage />);
    expect(screen.getAllByText(/DRAGO/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Server-verified licensing/i)).toBeTruthy();
  });

  it('validates LoginPage client-side before sending request', () => {
    renderWithProviders(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));
    expect(screen.getByText(/Username is required/i)).toBeTruthy();
  });

  it('renders DurationBuilder with Hours, Days, Years, Date & Time, and Examples', () => {
    let current: Parameters<typeof DurationBuilder>[0]['value'] = {
      mode: 'days',
      amount: 30,
    };
    const { rerender } = render(
      <DurationBuilder
        value={current}
        onChange={(next) => {
          current = next;
        }}
      />
    );
    expect(screen.getByText(/Examples:/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hours' }));
    expect(current.mode).toBe('hours');
    rerender(<DurationBuilder value={current} onChange={() => {}} />);
    expect(screen.getByText(/Duration in Hours/i)).toBeTruthy();
  });

  it('filters DataTable rows by search query', () => {
    interface Row {
      id: string;
      name: string;
    }
    const cols: ColumnDef<Row>[] = [
      { key: 'name', header: 'Name', render: (r) => <span>{r.name}</span> },
    ];
    render(
      <DataTable
        data={[
          { id: '1', name: 'Drago Studio Pro' },
          { id: '2', name: 'PacketForge CLI' },
        ]}
        columns={cols}
        keyExtractor={(r) => r.id}
        searchPlaceholder="Filter apps"
        searchFilter={(r, q) => r.name.toLowerCase().includes(q)}
      />
    );
    fireEvent.change(screen.getByPlaceholderText('Filter apps'), {
      target: { value: 'packet' },
    });
    expect(screen.queryByText('Drago Studio Pro')).toBeNull();
    expect(screen.getByText('PacketForge CLI')).toBeTruthy();
  });
});
