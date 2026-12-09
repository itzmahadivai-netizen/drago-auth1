import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge, statusToBadgeProps } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { Input } from '@/src/components/ui/Input';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface AppRow {
  id: string;
  name: string;
  hwidResetCooldownHours: number;
  maxHwidResets: number;
}

interface DeviceRow {
  id: string;
  label: string;
  hwidHash: string;
  username: string;
  status: string;
}

export function HwidManagementPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [apps, setApps] = useState<AppRow[]>([]);
  const [selectedAppId, setSelectedAppId] = useState('');
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [cooldownHours, setCooldownHours] = useState('72');
  const [maxResets, setMaxResets] = useState('3');

  const loadData = useCallback(async () => {
    try {
      const [aRes, dRes] = await Promise.all([
        apiFetch<{ applications: AppRow[] }>('/api/admin/applications'),
        apiFetch<{ devices: DeviceRow[] }>('/api/admin/devices'),
      ]);
      setApps(aRes.applications);
      setDevices(dRes.devices);
      if (!selectedAppId && aRes.applications.length > 0) {
        const first = aRes.applications[0];
        setSelectedAppId(first.id);
        setCooldownHours(String(first.hwidResetCooldownHours));
        setMaxResets(String(first.maxHwidResets));
      }
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  }, [apiFetch, selectedAppId, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const savePolicy = async () => {
    if (!selectedAppId) return;
    try {
      await apiFetch(`/api/admin/applications/${selectedAppId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          hwidResetCooldownHours: Math.max(0, Number(cooldownHours) || 0),
          maxHwidResets: Math.max(0, Number(maxResets) || 0),
        }),
      });
      await loadData();
      toast({ title: 'HWID policy updated', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const resetDevice = async (id: string) => {
    try {
      await apiFetch(`/api/admin/devices/${id}`, { method: 'DELETE' });
      await loadData();
      toast({ title: 'HWID binding reset', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-white">HWID Management</h2>
          <p className="mt-1 text-xs text-zinc-400">
            Configure per-application HWID reset cooldowns and unbind hardware slots.
          </p>
        </div>

        <Card>
          <h3 className="font-display text-sm font-semibold text-white">
            Application HWID Reset Policy
          </h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Application
              </label>
              <select
                value={selectedAppId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedAppId(id);
                  const found = apps.find((a) => a.id === id);
                  if (found) {
                    setCooldownHours(String(found.hwidResetCooldownHours));
                    setMaxResets(String(found.maxHwidResets));
                  }
                }}
                className="drago-focus h-10 w-full rounded-lg border border-white/12 bg-[#0c0c0d] px-3 text-sm text-zinc-100"
              >
                {apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Cooldown (Hours)"
              type="number"
              value={cooldownHours}
              onChange={(e) => setCooldownHours(e.target.value)}
            />
            <Input
              label="Max Resets"
              type="number"
              value={maxResets}
              onChange={(e) => setMaxResets(e.target.value)}
            />
            <div className="flex items-end">
              <Button variant="secondary" className="w-full" onClick={savePolicy}>
                Save Policy
              </Button>
            </div>
          </div>
        </Card>

        <Card padding="none">
          <div className="border-b border-white/[0.08] px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Bound Hardware Records
            </h3>
          </div>
          {devices.length === 0 ? (
            <EmptyState
              title="No hardware bindings recorded"
              description="Devices bound through SDK calls appear here for reset management."
            />
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {devices.map((dev) => {
                const badge = statusToBadgeProps(dev.status);
                return (
                  <div
                    key={dev.id}
                    className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-medium text-white">{dev.username}</span>
                        <Badge tone={badge.tone} icon={badge.icon}>
                          {dev.status}
                        </Badge>
                      </div>
                      <p className="mt-1 font-mono text-xs text-zinc-400">
                        {dev.label} · {dev.hwidHash.slice(0, 24)}...
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                      onClick={() => resetDevice(dev.id)}
                    >
                      Reset HWID
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </PageTransition>
  );
}
