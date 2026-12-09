import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, ShieldCheck, Unlock } from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge, statusToBadgeProps } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { Input } from '@/src/components/ui/Input';
import { Modal } from '@/src/components/ui/Modal';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface SecurityEventRow {
  id: string;
  type: string;
  severity: string;
  sourceIp: string;
  actor: string;
  detail: string;
  mitigated: boolean;
  createdAt: string;
}

interface IpRuleRow {
  id: string;
  ipAddress: string;
  action: 'allow' | 'block';
  reason: string;
  dryRun: boolean;
  expiresAt: string | null;
}

export function SecurityCenterPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [events, setEvents] = useState<SecurityEventRow[]>([]);
  const [rules, setRules] = useState<IpRuleRow[]>([]);
  const [dryRun, setDryRun] = useState(false);
  const [rateLimitPerMin, setRateLimitPerMin] = useState('60');
  const [ruleOpen, setRuleOpen] = useState(false);
  const [ruleIp, setRuleIp] = useState('');
  const [ruleAction, setRuleAction] = useState<'block' | 'allow'>('block');
  const [ruleReason, setRuleReason] = useState('');

  const loadSecurity = useCallback(async () => {
    try {
      const res = await apiFetch<{
        events: SecurityEventRow[];
        rules: IpRuleRow[];
        config: { rateLimitPerMin?: number; dryRunFirewall?: boolean };
      }>('/api/admin/security');
      setEvents(res.events);
      setRules(res.rules);
      setDryRun(Boolean(res.config?.dryRunFirewall));
      setRateLimitPerMin(String(res.config?.rateLimitPerMin ?? 60));
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  }, [apiFetch, toast]);

  useEffect(() => {
    loadSecurity();
    const id = window.setInterval(loadSecurity, 10000);
    return () => window.clearInterval(id);
  }, [loadSecurity]);

  const saveConfig = async (nextDryRun = dryRun) => {
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          rateLimitPerMin: Math.max(5, Number(rateLimitPerMin) || 60),
          dryRunFirewall: nextDryRun,
        }),
      });
      await loadSecurity();
      toast({ title: 'Firewall configuration saved', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const addIpRule = async () => {
    if (!ruleIp.trim() || !ruleReason.trim()) return;
    try {
      await apiFetch('/api/admin/security/ip-rules', {
        method: 'POST',
        body: JSON.stringify({
          ipAddress: ruleIp.trim(),
          action: ruleAction,
          reason: ruleReason.trim(),
          dryRun,
        }),
      });
      setRuleIp('');
      setRuleReason('');
      setRuleOpen(false);
      await loadSecurity();
      toast({ title: 'IP rule saved', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const removeRule = async (id: string) => {
    try {
      await apiFetch(`/api/admin/security/ip-rules/${id}`, { method: 'DELETE' });
      await loadSecurity();
      toast({ title: 'IP rule removed (unblocked)', variant: 'info' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Security Center</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Live Postgres rate limiting, IP allow/block rules, and security alerts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={loadSecurity}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              variant={dryRun ? 'secondary' : 'outline'}
              leftIcon={<ShieldCheck className="h-4 w-4" />}
              onClick={() => saveConfig(!dryRun)}
            >
              {dryRun ? 'Dry-Run: Active' : 'Enable Dry-Run Mode'}
            </Button>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setRuleOpen(true)}
            >
              Add IP Rule
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <Input
              label="API Rate Limit (req / min / IP)"
              type="number"
              value={rateLimitPerMin}
              onChange={(e) => setRateLimitPerMin(e.target.value)}
            />
          </Card>
          <Card>
            <p className="text-xs font-medium text-zinc-400">Owner Safety Lock</p>
            <p className="mt-2 text-sm font-medium text-white">
              OWNER accounts are exempt from auto-lockouts
            </p>
            <p className="mt-1 text-xs text-zinc-500">Enforced server-side</p>
          </Card>
          <Card className="flex items-end">
            <Button variant="primary" className="w-full" onClick={() => saveConfig(dryRun)}>
              Save Thresholds
            </Button>
          </Card>
        </div>

        <Card padding="none">
          <div className="border-b border-white/[0.08] px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-white">
              IP Allowlist & Blocklist Rules
            </h3>
          </div>
          {rules.length === 0 ? (
            <EmptyState
              title="No IP rules configured"
              description="Add an IP allow or block rule with optional expiration."
            />
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm text-white">{r.ipAddress}</span>
                      <Badge tone={r.action === 'block' ? 'danger' : 'active'}>
                        {r.action}
                      </Badge>
                      {r.dryRun && <Badge tone="warning">dry-run</Badge>}
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">{r.reason}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<Unlock className="h-3.5 w-3.5" />}
                    onClick={() => removeRule(r.id)}
                  >
                    Remove / Unblock
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="none">
          <div className="border-b border-white/[0.08] px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Recent Security Events
            </h3>
          </div>
          {events.length === 0 ? (
            <EmptyState
              title="No security events logged"
              description="Brute-force lockouts, replay rejections, and bursts appear here."
            />
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {events.map((ev) => {
                const badge = statusToBadgeProps(ev.severity);
                return (
                  <div key={ev.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white">{ev.type}</span>
                      <Badge tone={badge.tone} icon={badge.icon}>
                        {ev.severity}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">{ev.detail}</p>
                    <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                      {ev.sourceIp} · Actor: {ev.actor} ·{' '}
                      {new Date(ev.createdAt).toLocaleString()}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Modal
          open={ruleOpen}
          onClose={() => setRuleOpen(false)}
          title="Add IP Firewall Rule"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setRuleOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={addIpRule}>
                Save Rule
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <Input
              label="IP Address"
              placeholder="203.0.113.45"
              value={ruleIp}
              onChange={(e) => setRuleIp(e.target.value)}
            />
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Action
              </label>
              <select
                value={ruleAction}
                onChange={(e) => setRuleAction(e.target.value as 'block' | 'allow')}
                className="drago-focus h-10 w-full rounded-lg border border-white/12 bg-[#0c0c0d] px-3 text-sm text-zinc-100"
              >
                <option value="block">Block</option>
                <option value="allow">Allow</option>
              </select>
            </div>
            <Input
              label="Reason"
              placeholder="Repeated credential stuffing"
              value={ruleReason}
              onChange={(e) => setRuleReason(e.target.value)}
            />
          </div>
        </Modal>
      </div>
    </PageTransition>
  );
}
