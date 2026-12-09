import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge, statusToBadgeProps } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { DataTable, type ColumnDef } from '@/src/components/ui/DataTable';
import { ConfirmDialog } from '@/src/components/ui/Modal';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface ApiDevice {
  id: string;
  hwidHash: string;
  label: string;
  username: string;
  appName: string;
  ipAddress: string;
  lastSeenAt: string;
  status: string;
}

export function DevicesPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [devices, setDevices] = useState<ApiDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [removeTarget, setRemoveTarget] = useState<ApiDevice | null>(null);

  const fetchDevices = useCallback(async () => {
    try {
      const res = await apiFetch<{ devices: ApiDevice[] }>('/api/admin/devices');
      setDevices(res.devices);
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, toast]);

  useEffect(() => {
    fetchDevices();
    const id = window.setInterval(fetchDevices, 10000);
    return () => window.clearInterval(id);
  }, [fetchDevices]);

  const removeDevice = async (dev: ApiDevice) => {
    try {
      await apiFetch(`/api/admin/devices/${dev.id}`, { method: 'DELETE' });
      await fetchDevices();
      toast({ title: `Unbound ${dev.label}`, variant: 'warning' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const columns: ColumnDef<ApiDevice>[] = [
    {
      key: 'label',
      header: 'Device Label / HWID Hash',
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.label}</p>
          <p className="font-mono text-[11px] text-zinc-500">
            {row.hwidHash.slice(0, 22)}...
          </p>
        </div>
      ),
    },
    {
      key: 'username',
      header: 'User',
      render: (row) => <span className="text-zinc-200">{row.username}</span>,
    },
    {
      key: 'appName',
      header: 'Application',
      render: (row) => <span className="text-zinc-300">{row.appName}</span>,
    },
    {
      key: 'ipAddress',
      header: 'Last IP',
      render: (row) => <span className="font-mono text-zinc-300">{row.ipAddress}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const badge = statusToBadgeProps(row.status);
        return (
          <Badge tone={badge.tone} icon={badge.icon}>
            {row.status}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          title="Unbind device"
          onClick={() => setRemoveTarget(row)}
          className="drago-focus rounded-md p-1.5 text-zinc-400 hover:bg-[#26090D] hover:text-[#FF233F]"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      ),
    },
  ];

  return (
    <PageTransition>
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Devices</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Live hardware bindings recorded via /api/v1/login and /api/v1/license.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={fetchDevices}
          >
            Refresh
          </Button>
        </div>

        <DataTable
          data={devices}
          columns={columns}
          loading={loading}
          keyExtractor={(row) => row.id}
          emptyTitle="No bound devices yet"
          emptyDescription="Hardware fingerprints appear automatically when clients authenticate."
          searchPlaceholder="Search device label, HWID, or user..."
          searchFilter={(row, q) =>
            row.label.toLowerCase().includes(q) ||
            row.username.toLowerCase().includes(q) ||
            row.hwidHash.toLowerCase().includes(q)
          }
        />

        <ConfirmDialog
          open={Boolean(removeTarget)}
          onClose={() => setRemoveTarget(null)}
          onConfirm={() => removeTarget && removeDevice(removeTarget)}
          title="Unbind hardware device?"
          description="Removes this machine fingerprint from PostgreSQL immediately."
          confirmLabel="Remove Device"
        />
      </div>
    </PageTransition>
  );
}
