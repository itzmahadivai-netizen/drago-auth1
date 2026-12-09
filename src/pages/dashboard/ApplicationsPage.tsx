import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Code2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  Trash2,
} from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { DataTable, type ColumnDef } from '@/src/components/ui/DataTable';
import { Input } from '@/src/components/ui/Input';
import { ConfirmDialog, Modal } from '@/src/components/ui/Modal';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface ApiApplication {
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
  credentialPrefix: string | null;
  createdAt: string;
}

export interface AppCredentialsBundle {
  id: string;
  name: string;
  appId: string;
  appSecret: string;
  secretPrefix: string;
  version: string;
  publicKeyPem: string;
  createdAt?: string;
}

export function ApplicationsPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [apps, setApps] = useState<ApiApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ApiApplication | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [credModal, setCredModal] = useState<AppCredentialsBundle | null>(null);
  const [credLoading, setCredLoading] = useState(false);
  const [revealSecret, setRevealSecret] = useState(false);
  const [rotatingSecret, setRotatingSecret] = useState(false);

  const [newName, setNewName] = useState('');
  const [newVersion, setNewVersion] = useState('1.0.0');
  const [newMaxDevices, setNewMaxDevices] = useState('1');
  const [newHwidLock, setNewHwidLock] = useState(true);

  const apiBaseUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/v1` : '/api/v1';

  const fetchApps = useCallback(async () => {
    try {
      const res = await apiFetch<{ applications: ApiApplication[] }>('/api/admin/applications');
      setApps(res.applications);
    } catch (err) {
      toast({
        title: 'Failed to load applications',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, toast]);

  useEffect(() => {
    fetchApps();
    const id = window.setInterval(fetchApps, 10000);
    return () => window.clearInterval(id);
  }, [fetchApps]);

  const openCredentials = async (app: ApiApplication) => {
    setCredLoading(true);
    setRevealSecret(false);
    try {
      const res = await apiFetch<{ credentials: AppCredentialsBundle }>(
        `/api/admin/applications/${app.id}/credentials`
      );
      setCredModal(res.credentials);
    } catch (err) {
      toast({
        title: 'Failed to load credentials',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setCredLoading(false);
    }
  };

  const rotateSecret = async () => {
    if (!credModal) return;
    setRotatingSecret(true);
    try {
      const res = await apiFetch<{ credentials: AppCredentialsBundle }>(
        `/api/admin/applications/${credModal.id}/credentials/rotate`,
        { method: 'POST' }
      );
      setCredModal(res.credentials);
      setRevealSecret(true);
      await fetchApps();
      toast({
        title: 'App Secret rotated',
        description: 'Previous secret has been invalidated immediately.',
        variant: 'success',
      });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    } finally {
      setRotatingSecret(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      toast({ title: 'Application name is required', variant: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        application: ApiApplication;
        credentials: AppCredentialsBundle;
      }>('/api/admin/applications', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          version: newVersion.trim() || '1.0.0',
          maxDevices: Math.max(1, Number(newMaxDevices) || 1),
          hwidLock: newHwidLock,
        }),
      });
      setCreateOpen(false);
      setNewName('');
      await fetchApps();
      setCredModal(res.credentials);
      setRevealSecret(true);
      toast({ title: 'Application & credentials created', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Failed to create application',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (app: ApiApplication) => {
    try {
      await apiFetch(`/api/admin/applications/${app.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !app.enabled }),
      });
      await fetchApps();
      toast({
        title: `${app.name} ${app.enabled ? 'disabled' : 'enabled'}`,
        variant: 'info',
      });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const deleteApp = async (app: ApiApplication) => {
    try {
      await apiFetch(`/api/admin/applications/${app.id}`, { method: 'DELETE' });
      await fetchApps();
      toast({ title: `Deleted ${app.name}`, variant: 'warning' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const copyField = (label: string, value: string) => {
    navigator.clipboard?.writeText(value);
    toast({ title: `Copied ${label}`, variant: 'info' });
  };

  const columns: ColumnDef<ApiApplication>[] = [
    {
      key: 'name',
      header: 'Application',
      sortable: true,
      sortValue: (row) => row.name,
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.name}</p>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
            <span>{row.appId}</span>
            <button
              type="button"
              onClick={() => copyField('App ID', row.appId)}
              aria-label={`Copy ${row.appId}`}
              className="text-zinc-500 hover:text-white"
            >
              <Copy className="h-3 w-3" />
            </button>
          </div>
        </div>
      ),
    },
    {
      key: 'credentials',
      header: 'Secret',
      render: (row) => (
        <span className="font-mono text-xs text-zinc-400">
          {row.credentialPrefix || 'Click Credentials'}
        </span>
      ),
    },
    {
      key: 'version',
      header: 'Version',
      sortable: true,
      sortValue: (row) => row.version,
      render: (row) => <span className="font-mono text-zinc-300">{row.version}</span>,
    },
    {
      key: 'hwid',
      header: 'HWID Policy',
      render: (row) => (
        <span className="text-zinc-300 tabular-nums">
          {row.hwidLock ? `Locked (${row.maxDevices} max)` : `Unlocked (${row.maxDevices} max)`}
        </span>
      ),
    },
    {
      key: 'licenses',
      header: 'Keys / Users',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-zinc-200 tabular-nums">
          {row.activeLicenses} keys · {row.activeUsers} users
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge tone={row.enabled ? 'active' : 'muted'} icon={row.enabled ? 'check' : 'clock'}>
          {row.enabled ? 'Enabled' : 'Disabled'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          <Button
            size="sm"
            variant="outline"
            leftIcon={<KeyRound className="h-3.5 w-3.5" />}
            onClick={() => openCredentials(row)}
          >
            Credentials
          </Button>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<Code2 className="h-3.5 w-3.5" />}
            onClick={() => navigate(`/dashboard/sdk-docs?appId=${row.id}`)}
          >
            Examples
          </Button>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<Settings2 className="h-3.5 w-3.5" />}
            onClick={() => toggleStatus(row)}
          >
            {row.enabled ? 'Disable' : 'Enable'}
          </Button>
          <button
            type="button"
            title="Delete application"
            onClick={() => setDeleteTarget(row)}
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
            <h2 className="font-display text-xl font-bold text-white">Applications & Credentials</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Manage applications, inspect/rotate App Secrets, and jump directly to ready-to-copy SDK code.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={fetchApps}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setCreateOpen(true)}
            >
              New Application
            </Button>
          </div>
        </div>

        <DataTable
          data={apps}
          columns={columns}
          loading={loading || credLoading}
          keyExtractor={(row) => row.id}
          emptyTitle="No applications registered yet"
          emptyDescription="Create your first software application to issue App IDs, App Secrets, and licenses."
          searchPlaceholder="Search by name or App ID..."
          searchFilter={(row, q) =>
            row.name.toLowerCase().includes(q) || row.appId.toLowerCase().includes(q)
          }
        />

        {/* Create Application Modal */}
        <Modal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          title="Register Application"
          description="Creates an application with a public App ID and hashed App Secret."
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={submitting}
                onClick={handleCreate}
              >
                Create Application
              </Button>
            </>
          }
        >
          <form onSubmit={handleCreate} className="space-y-4">
            <Input
              label="Application Name"
              placeholder="e.g. Drago Studio Pro"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Client Version"
                placeholder="1.0.0"
                value={newVersion}
                onChange={(e) => setNewVersion(e.target.value)}
              />
              <Input
                label="Max Devices"
                type="number"
                min={1}
                max={100}
                value={newMaxDevices}
                onChange={(e) => setNewMaxDevices(e.target.value)}
              />
            </div>
            <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0c0c0d] px-3.5 py-2.5 text-xs text-zinc-200">
              <span>Enforce HWID hardware binding</span>
              <input
                type="checkbox"
                checked={newHwidLock}
                onChange={(e) => setNewHwidLock(e.target.checked)}
                className="h-4 w-4 accent-[#E50924]"
              />
            </label>
          </form>
        </Modal>

        {/* Application Credentials Modal */}
        <Modal
          open={Boolean(credModal)}
          onClose={() => setCredModal(null)}
          title={`Application Credentials — ${credModal?.name ?? ''}`}
          description="Copy these credentials into your Console, Desktop Form, or Website integration."
          maxWidth="xl"
          footer={
            <>
              <Button
                variant="outline"
                size="sm"
                loading={rotatingSecret}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={rotateSecret}
              >
                Rotate Secret
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Code2 className="h-3.5 w-3.5" />}
                onClick={() => {
                  const id = credModal?.id;
                  setCredModal(null);
                  navigate(`/dashboard/sdk-docs${id ? `?appId=${id}` : ''}`);
                }}
              >
                Open SDK Examples & ZIPs
              </Button>
              <Button variant="primary" size="sm" onClick={() => setCredModal(null)}>
                Done
              </Button>
            </>
          }
        >
          {credModal && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <CredentialRow
                  label="App Name"
                  value={credModal.name}
                  onCopy={() => copyField('App Name', credModal.name)}
                />
                <CredentialRow
                  label="Version"
                  value={credModal.version}
                  onCopy={() => copyField('Version', credModal.version)}
                />
              </div>

              <CredentialRow
                label="App ID (Public)"
                value={credModal.appId}
                onCopy={() => copyField('App ID', credModal.appId)}
              />

              <div className="rounded-lg border border-[#E50924]/30 bg-[#0c0a0b] p-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#FF6B7D]">
                    App Secret (Keep confidential on Website backends)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRevealSecret((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                    >
                      {revealSecret ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      {revealSecret ? 'Hide' : 'Reveal'}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyField('App Secret', credModal.appSecret)}
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white"
                    >
                      <Copy className="h-3 w-3" />
                      Copy
                    </button>
                  </div>
                </div>
                <p className="break-all font-mono text-xs text-white">
                  {revealSecret ? credModal.appSecret : credModal.secretPrefix}
                </p>
              </div>

              <CredentialRow
                label="API Base URL"
                value={apiBaseUrl}
                onCopy={() => copyField('API Base URL', apiBaseUrl)}
              />

              <div className="rounded-lg border border-white/10 bg-[#0c0c0d] p-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-400">
                    Ed25519 Public Key (Response Verification)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyField('Ed25519 Public Key', credModal.publicKeyPem)}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white"
                  >
                    <Copy className="h-3 w-3" />
                    Copy PEM
                  </button>
                </div>
                <pre className="max-h-24 overflow-auto font-mono text-[10px] leading-relaxed text-zinc-300">
                  {credModal.publicKeyPem}
                </pre>
              </div>
            </div>
          )}
        </Modal>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => deleteTarget && deleteApp(deleteTarget)}
          title={`Delete ${deleteTarget?.name ?? 'application'}?`}
          description="This deletes the application and all linked licenses, plans, devices, and variables."
          confirmLabel="Delete Application"
        />
      </div>
    </PageTransition>
  );
}

function CredentialRow({
  label,
  value,
  onCopy,
}: {
  label: string;
  value: string;
  onCopy: () => void;
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-[#0c0c0d] p-3">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[11px] font-medium text-zinc-400">{label}</span>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white"
        >
          <Copy className="h-3 w-3" />
          Copy
        </button>
      </div>
      <p className="break-all font-mono text-xs text-white">{value}</p>
    </div>
  );
}
