import React, { useCallback, useEffect, useState } from 'react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { Input } from '@/src/components/ui/Input';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

export function SystemSettingsPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [siteName, setSiteName] = useState('DRAGO AUTH');
  const [skewSeconds, setSkewSeconds] = useState('30');
  const [registrationOpen, setRegistrationOpen] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const res = await apiFetch<{
        settings: {
          siteName?: string;
          skewSeconds?: number;
          registrationOpen?: boolean;
        };
      }>('/api/admin/settings');
      setSiteName(res.settings.siteName ?? 'DRAGO AUTH');
      setSkewSeconds(String(res.settings.skewSeconds ?? 30));
      setRegistrationOpen(res.settings.registrationOpen !== false);
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  }, [apiFetch, toast]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          siteName: siteName.trim() || 'DRAGO AUTH',
          skewSeconds: Math.max(5, Number(skewSeconds) || 30),
          registrationOpen,
        }),
      });
      toast({ title: 'System settings saved', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageTransition>
      <form onSubmit={handleSave} className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-white">System Settings</h2>
          <p className="mt-1 text-xs text-zinc-400">
            Persisted PostgreSQL configuration for registration and SDK clock tolerance.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="space-y-4">
            <h3 className="font-display text-sm font-semibold text-white">
              General & Protocol
            </h3>
            <Input
              label="Instance Display Name"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
            />
            <Input
              label="Max SDK Request Clock Skew (seconds)"
              type="number"
              value={skewSeconds}
              onChange={(e) => setSkewSeconds(e.target.value)}
            />
          </Card>

          <Card className="space-y-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Registration Access
            </h3>
            <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0c0c0d] px-3.5 py-3 text-xs text-zinc-200">
              <span>Allow public user registration</span>
              <input
                type="checkbox"
                checked={registrationOpen}
                onChange={(e) => setRegistrationOpen(e.target.checked)}
                className="h-4 w-4 accent-[#E50924]"
              />
            </label>
          </Card>
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={saving}>
            Save Configuration
          </Button>
        </div>
      </form>
    </PageTransition>
  );
}
