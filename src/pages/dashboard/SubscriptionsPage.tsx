import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { Input } from '@/src/components/ui/Input';
import { Modal } from '@/src/components/ui/Modal';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface ApiPlan {
  id: string;
  appId: string;
  appName: string;
  name: string;
  level: number;
  durationDays: number;
  maxDevices: number;
  priceLabel: string;
}

interface AppOption {
  id: string;
  name: string;
}

export function SubscriptionsPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [plans, setPlans] = useState<ApiPlan[]>([]);
  const [apps, setApps] = useState<AppOption[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [appId, setAppId] = useState('');
  const [name, setName] = useState('');
  const [level, setLevel] = useState('1');
  const [durationDays, setDurationDays] = useState('30');
  const [maxDevices, setMaxDevices] = useState('1');
  const [priceLabel, setPriceLabel] = useState('$19 / mo');

  const fetchPlans = useCallback(async () => {
    try {
      const [pRes, aRes] = await Promise.all([
        apiFetch<{ plans: ApiPlan[] }>('/api/admin/subscriptions'),
        apiFetch<{ applications: AppOption[] }>('/api/admin/applications'),
      ]);
      setPlans(pRes.plans);
      setApps(aRes.applications);
      if (!appId && aRes.applications.length > 0) setAppId(aRes.applications[0].id);
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  }, [apiFetch, appId, toast]);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const handleAdd = async () => {
    if (!appId || name.trim().length < 2) {
      toast({ title: 'Select an application and enter a plan name', variant: 'error' });
      return;
    }
    try {
      await apiFetch('/api/admin/subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          appId,
          name: name.trim(),
          level: Math.max(1, Number(level) || 1),
          durationDays: Math.max(1, Number(durationDays) || 30),
          maxDevices: Math.max(1, Number(maxDevices) || 1),
          priceLabel: priceLabel.trim() || '$0',
        }),
      });
      setName('');
      setModalOpen(false);
      await fetchPlans();
      toast({ title: 'Subscription plan created', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/admin/subscriptions/${id}`, { method: 'DELETE' });
      await fetchPlans();
      toast({ title: 'Subscription plan removed', variant: 'info' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  return (
    <PageTransition>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Subscriptions</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Manage application subscription tiers, levels, and device quotas.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={fetchPlans}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setModalOpen(true)}
            >
              Create Plan
            </Button>
          </div>
        </div>

        {plans.length === 0 ? (
          <Card>
            <EmptyState
              title="No subscription plans yet"
              description="Create a subscription tier linked to one of your applications."
              actionLabel="Create Plan"
              onAction={() => setModalOpen(true)}
            />
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {plans.map((plan) => (
              <Card key={plan.id} interactive className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-zinc-400">{plan.appName}</p>
                      <h3 className="mt-1 font-display text-lg font-semibold text-white">
                        {plan.name}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[#FF233F]">
                        {plan.priceLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(plan.id)}
                        className="rounded p-1 text-zinc-500 hover:bg-[#26090D] hover:text-[#FF233F]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/[0.08] pt-4 text-xs">
                    <div>
                      <span className="block text-zinc-500">Level</span>
                      <span className="mt-0.5 block font-mono text-zinc-200 tabular-nums">
                        Tier {plan.level}
                      </span>
                    </div>
                    <div>
                      <span className="block text-zinc-500">Duration</span>
                      <span className="mt-0.5 block font-mono text-zinc-200 tabular-nums">
                        {plan.durationDays} days
                      </span>
                    </div>
                    <div>
                      <span className="block text-zinc-500">Max Devices</span>
                      <span className="mt-0.5 block font-mono text-zinc-200 tabular-nums">
                        {plan.maxDevices}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="New Subscription Plan"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleAdd}>
                Save Plan
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Application
              </label>
              <select
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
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
              label="Plan Name"
              placeholder="e.g. Studio Pro Monthly"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div className="grid grid-cols-3 gap-3">
              <Input
                label="Tier Level"
                type="number"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
              />
              <Input
                label="Days"
                type="number"
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
              />
              <Input
                label="Max Devices"
                type="number"
                value={maxDevices}
                onChange={(e) => setMaxDevices(e.target.value)}
              />
            </div>
            <Input
              label="Display Price Label"
              value={priceLabel}
              onChange={(e) => setPriceLabel(e.target.value)}
            />
          </div>
        </Modal>
      </div>
    </PageTransition>
  );
}
