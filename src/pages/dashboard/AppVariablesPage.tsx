import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { DataTable, type ColumnDef } from '@/src/components/ui/DataTable';
import { Input } from '@/src/components/ui/Input';
import { Modal } from '@/src/components/ui/Modal';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface ApiVar {
  id: string;
  key: string;
  value: string;
  scope: 'global' | 'per_user';
  appName: string;
  targetUser: string | null;
  updatedAt: string;
}

interface AppOption {
  id: string;
  name: string;
}

export function AppVariablesPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [vars, setVars] = useState<ApiVar[]>([]);
  const [apps, setApps] = useState<AppOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const [appId, setAppId] = useState('');
  const [keyName, setKeyName] = useState('');
  const [val, setVal] = useState('');

  const fetchVars = useCallback(async () => {
    try {
      const [vRes, aRes] = await Promise.all([
        apiFetch<{ variables: ApiVar[] }>('/api/admin/variables'),
        apiFetch<{ applications: AppOption[] }>('/api/admin/applications'),
      ]);
      setVars(vRes.variables);
      setApps(aRes.applications);
      if (!appId && aRes.applications.length > 0) setAppId(aRes.applications[0].id);
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, appId, toast]);

  useEffect(() => {
    fetchVars();
  }, [fetchVars]);

  const handleAdd = async () => {
    if (!appId || !keyName.trim() || !val.trim()) {
      toast({ title: 'Application, key, and value are required', variant: 'error' });
      return;
    }
    try {
      await apiFetch('/api/admin/variables', {
        method: 'POST',
        body: JSON.stringify({
          appId,
          key: keyName.trim().toUpperCase(),
          value: val.trim(),
          scope: 'global',
        }),
      });
      setKeyName('');
      setVal('');
      setOpen(false);
      await fetchVars();
      toast({ title: 'Application variable saved', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/admin/variables/${id}`, { method: 'DELETE' });
      await fetchVars();
      toast({ title: 'Variable deleted', variant: 'info' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const columns: ColumnDef<ApiVar>[] = [
    {
      key: 'key',
      header: 'Variable Key',
      sortable: true,
      sortValue: (row) => row.key,
      render: (row) => <span className="font-mono text-white">{row.key}</span>,
    },
    {
      key: 'value',
      header: 'Value',
      render: (row) => <span className="font-mono text-zinc-300">{row.value}</span>,
    },
    {
      key: 'scope',
      header: 'Scope',
      render: (row) => (
        <Badge tone={row.scope === 'global' ? 'neutral' : 'warning'}>
          {row.scope === 'global' ? 'Global' : `User: ${row.targetUser}`}
        </Badge>
      ),
    },
    {
      key: 'appName',
      header: 'Application',
      render: (row) => <span className="text-zinc-300">{row.appName}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() => handleDelete(row.id)}
          className="rounded p-1.5 text-zinc-400 hover:bg-[#26090D] hover:text-[#FF233F]"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      ),
    },
  ];

  return (
    <PageTransition>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Application Variables
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Server-controlled runtime variables delivered after SDK verification.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setOpen(true)}
          >
            Add Variable
          </Button>
        </div>

        <DataTable
          data={vars}
          columns={columns}
          loading={loading}
          keyExtractor={(row) => row.id}
          emptyTitle="No variables defined"
          emptyDescription="Add server variables fetched securely via /api/v1/var."
          searchPlaceholder="Search key or application..."
          searchFilter={(row, q) =>
            row.key.toLowerCase().includes(q) || row.appName.toLowerCase().includes(q)
          }
        />

        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Add Application Variable"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleAdd}>
                Save Variable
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
              label="Key"
              placeholder="FEATURE_REMOTE_CONFIG"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
            />
            <Input
              label="Value"
              placeholder="enabled"
              value={val}
              onChange={(e) => setVal(e.target.value)}
            />
          </div>
        </Modal>
      </div>
    </PageTransition>
  );
}
