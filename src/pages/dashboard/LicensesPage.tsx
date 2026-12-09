import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, Copy, Download, KeyRound, Pause, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { DurationBuilder } from '@/src/components/common/DurationBuilder';
import { LiveCountdown } from '@/src/components/common/LiveCountdown';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge, statusToBadgeProps } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { DataTable, type ColumnDef } from '@/src/components/ui/DataTable';
import { Input } from '@/src/components/ui/Input';
import { ConfirmDialog, Modal } from '@/src/components/ui/Modal';
import { Tabs } from '@/src/components/ui/Tabs';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import type { DurationPayload } from '@/src/lib/duration';
import type { LicenseStatus, LicenseType } from '@/src/types';

interface ApiLicense {
  id: string;
  keyPrefix: string;
  appId: string;
  appName: string;
  type: LicenseType;
  status: LicenseStatus;
  assignedUser: string | null;
  devicesUsed: number;
  maxDevices: number;
  expiresAt: string | null;
  note: string | null;
  createdAt: string;
}

interface AppOption {
  id: string;
  name: string;
}

export function LicensesPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [licenses, setLicenses] = useState<ApiLicense[]>([]);
  const [apps, setApps] = useState<AppOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | LicenseStatus>('all');

  const [generateOpen, setGenerateOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generatedKeys, setGeneratedKeys] = useState<string[] | null>(null);

  const [genAppId, setGenAppId] = useState('');
  const [genType, setGenType] = useState<LicenseType>('subscription');
  const [genCount, setGenCount] = useState('1');
  const [genPrefix, setGenPrefix] = useState('DRAGO');
  const [genMaxDevices, setGenMaxDevices] = useState('1');
  const [genNote, setGenNote] = useState('');
  const [genDuration, setGenDuration] = useState<DurationPayload>({
    mode: 'days',
    amount: 30,
  });

  const [confirmTarget, setConfirmTarget] = useState<{
    id: string;
    action: 'ban' | 'revoke' | 'suspend' | 'delete';
  } | null>(null);

  const fetchLicenses = useCallback(async () => {
    try {
      const [lRes, aRes] = await Promise.all([
        apiFetch<{ licenses: ApiLicense[] }>('/api/admin/licenses'),
        apiFetch<{ applications: AppOption[] }>('/api/admin/applications'),
      ]);
      setLicenses(lRes.licenses);
      setApps(aRes.applications);
      if (!genAppId && aRes.applications.length > 0) {
        setGenAppId(aRes.applications[0].id);
      }
    } catch (err) {
      toast({
        title: 'Failed to load licenses',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, genAppId, toast]);

  useEffect(() => {
    fetchLicenses();
    const id = window.setInterval(fetchLicenses, 10000);
    return () => window.clearInterval(id);
  }, [fetchLicenses]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return licenses;
    return licenses.filter((item) => item.status === statusFilter);
  }, [licenses, statusFilter]);

  const handleGenerate = async () => {
    if (!genAppId) {
      toast({
        title: 'Create an Application first',
        description: 'Licenses belong to an application.',
        variant: 'error',
      });
      return;
    }
    setGenerating(true);
    try {
      const res = await apiFetch<{ plaintextKeys: string[] }>('/api/admin/licenses', {
        method: 'POST',
        body: JSON.stringify({
          appId: genAppId,
          type: genType,
          count: Math.min(1000, Math.max(1, Number(genCount) || 1)),
          prefix: genPrefix.trim() || 'DRAGO',
          maxDevices: Math.max(1, Number(genMaxDevices) || 1),
          note: genNote.trim() || undefined,
          duration: genType === 'lifetime' ? { mode: 'lifetime' } : genDuration,
        }),
      });
      setGenerateOpen(false);
      setGeneratedKeys(res.plaintextKeys);
      await fetchLicenses();
      toast({
        title: `Generated ${res.plaintextKeys.length} hashed key(s)`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Failed to generate keys',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setGenerating(false);
    }
  };

  const downloadCsv = (keys: string[]) => {
    const csv = ['license_key', ...keys].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drago-licenses-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyAction = async (
    id: string,
    action: 'ban' | 'revoke' | 'suspend' | 'delete'
  ) => {
    try {
      if (action === 'delete') {
        await apiFetch(`/api/admin/licenses/${id}`, { method: 'DELETE' });
        toast({ title: 'License deleted', variant: 'warning' });
      } else {
        const nextStatus: LicenseStatus =
          action === 'ban' ? 'banned' : action === 'revoke' ? 'revoked' : 'suspended';
        await apiFetch(`/api/admin/licenses/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });
        toast({ title: `License marked as ${nextStatus}`, variant: 'warning' });
      }
      await fetchLicenses();
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const columns: ColumnDef<ApiLicense>[] = [
    {
      key: 'keyPrefix',
      header: 'Key Prefix',
      sortable: true,
      sortValue: (row) => row.keyPrefix,
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-medium text-white">{row.keyPrefix}</p>
          {row.note && <p className="mt-0.5 text-[11px] text-zinc-500">{row.note}</p>}
        </div>
      ),
    },
    {
      key: 'appName',
      header: 'Application',
      sortable: true,
      sortValue: (row) => row.appName,
      render: (row) => <span className="text-zinc-200">{row.appName}</span>,
    },
    {
      key: 'type',
      header: 'Type',
      render: (row) => <span className="capitalize text-zinc-300">{row.type}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const props = statusToBadgeProps(row.status);
        return (
          <Badge tone={props.tone} icon={props.icon}>
            {row.status}
          </Badge>
        );
      },
    },
    {
      key: 'assignedUser',
      header: 'User / Devices',
      render: (row) => (
        <div>
          <p className="text-zinc-200">{row.assignedUser ?? 'Unassigned'}</p>
          <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
            {row.devicesUsed}/{row.maxDevices} devices
          </p>
        </div>
      ),
    },
    {
      key: 'expiresAt',
      header: 'Remaining / Expiry',
      render: (row) => <LiveCountdown expiresAt={row.expiresAt} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            title="Suspend license"
            onClick={() => setConfirmTarget({ id: row.id, action: 'suspend' })}
            className="drago-focus rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-amber-300"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Ban license"
            onClick={() => setConfirmTarget({ id: row.id, action: 'ban' })}
            className="drago-focus rounded-md p-1.5 text-zinc-400 hover:bg-[#26090D] hover:text-[#FF233F]"
          >
            <Ban className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Delete license"
            onClick={() => setConfirmTarget({ id: row.id, action: 'delete' })}
            className="drago-focus rounded-md p-1.5 text-zinc-400 hover:bg-[#26090D] hover:text-[#FF233F]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <PageTransition>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Licenses</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Generate SHA-256 hashed keys (up to 1,000 per batch) with live expiry timers.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={fetchLicenses}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setGenerateOpen(true)}
            >
              Generate Keys
            </Button>
          </div>
        </div>

        <Tabs
          activeId={statusFilter}
          onChange={(id) => setStatusFilter(id as 'all' | LicenseStatus)}
          items={[
            { id: 'all', label: 'All', count: licenses.length },
            {
              id: 'active',
              label: 'Active',
              count: licenses.filter((l) => l.status === 'active').length,
            },
            {
              id: 'unused',
              label: 'Unused',
              count: licenses.filter((l) => l.status === 'unused').length,
            },
            {
              id: 'suspended',
              label: 'Suspended',
              count: licenses.filter((l) => l.status === 'suspended').length,
            },
            {
              id: 'banned',
              label: 'Banned',
              count: licenses.filter((l) => l.status === 'banned').length,
            },
          ]}
        />

        <DataTable
          data={filtered}
          columns={columns}
          loading={loading}
          keyExtractor={(row) => row.id}
          emptyTitle="No licenses generated yet"
          emptyDescription="Generate your first license key batch for a registered application."
          searchPlaceholder="Search key prefix, user, or app..."
          searchFilter={(row, q) =>
            row.keyPrefix.toLowerCase().includes(q) ||
            (row.assignedUser ?? '').toLowerCase().includes(q) ||
            row.appName.toLowerCase().includes(q)
          }
          onResetFilters={() => setStatusFilter('all')}
        />

        <Modal
          open={generateOpen}
          onClose={() => setGenerateOpen(false)}
          title="Generate License Keys"
          description="Plaintext keys are shown ONCE on creation and stored strictly as SHA-256 digests."
          maxWidth="xl"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setGenerateOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={generating}
                leftIcon={<KeyRound className="h-3.5 w-3.5" />}
                onClick={handleGenerate}
              >
                Generate Batch
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Target Application
                </label>
                <select
                  value={genAppId}
                  onChange={(e) => setGenAppId(e.target.value)}
                  className="drago-focus h-10 w-full rounded-lg border border-white/12 bg-[#0c0c0d] px-3 text-sm text-zinc-100"
                >
                  {apps.length === 0 ? (
                    <option value="">No applications created yet</option>
                  ) : (
                    apps.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  License Type
                </label>
                <select
                  value={genType}
                  onChange={(e) => setGenType(e.target.value as LicenseType)}
                  className="drago-focus h-10 w-full rounded-lg border border-white/12 bg-[#0c0c0d] px-3 text-sm text-zinc-100"
                >
                  <option value="trial">Trial</option>
                  <option value="subscription">Subscription</option>
                  <option value="lifetime">Lifetime</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <Input
                label="Count (1–1000)"
                type="number"
                min={1}
                max={1000}
                value={genCount}
                onChange={(e) => setGenCount(e.target.value)}
              />
              <Input
                label="Prefix"
                value={genPrefix}
                onChange={(e) => setGenPrefix(e.target.value)}
              />
              <Input
                label="Max Devices"
                type="number"
                min={1}
                max={100}
                value={genMaxDevices}
                onChange={(e) => setGenMaxDevices(e.target.value)}
              />
              <Input
                label="Note"
                placeholder="Batch note"
                value={genNote}
                onChange={(e) => setGenNote(e.target.value)}
              />
            </div>

            {genType !== 'lifetime' && (
              <DurationBuilder
                value={genDuration}
                onChange={setGenDuration}
                allowLifetime={false}
              />
            )}
          </div>
        </Modal>

        {/* Plaintext Keys One-Time Reveal Modal */}
        <Modal
          open={Boolean(generatedKeys)}
          onClose={() => setGeneratedKeys(null)}
          title="Generated License Keys (Shown Once)"
          description="Copy or download CSV now. Only SHA-256 hashes are saved in PostgreSQL."
          maxWidth="lg"
          footer={
            <>
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Copy className="h-3.5 w-3.5" />}
                onClick={() => {
                  if (generatedKeys) {
                    navigator.clipboard?.writeText(generatedKeys.join('\n'));
                    toast({ title: 'Keys copied to clipboard', variant: 'info' });
                  }
                }}
              >
                Copy All
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => generatedKeys && downloadCsv(generatedKeys)}
              >
                Download CSV
              </Button>
              <Button size="sm" variant="primary" onClick={() => setGeneratedKeys(null)}>
                Done
              </Button>
            </>
          }
        >
          <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg border border-white/10 bg-[#080808] p-3">
            {generatedKeys?.map((k) => (
              <div key={k} className="font-mono text-xs text-white select-all">
                {k}
              </div>
            ))}
          </div>
        </Modal>

        <ConfirmDialog
          open={Boolean(confirmTarget)}
          onClose={() => setConfirmTarget(null)}
          onConfirm={() => {
            if (confirmTarget) {
              applyAction(confirmTarget.id, confirmTarget.action);
            }
          }}
          title={`Confirm license ${confirmTarget?.action ?? 'action'}?`}
          description="This updates the live PostgreSQL license state immediately."
          confirmLabel="Confirm"
        />
      </div>
    </PageTransition>
  );
}
