import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { RoleBadge } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { DataTable, type ColumnDef } from '@/src/components/ui/DataTable';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface AuditRow {
  id: string;
  actorUsername: string;
  actorRole: string;
  action: string;
  target: string;
  ipAddress: string;
  createdAt: string;
}

export function AuditLogsPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    try {
      const res = await apiFetch<{ logs: AuditRow[] }>('/api/admin/audit-logs');
      setLogs(res.logs);
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, toast]);

  useEffect(() => {
    fetchLogs();
    const id = window.setInterval(fetchLogs, 10000);
    return () => window.clearInterval(id);
  }, [fetchLogs]);

  const columns: ColumnDef<AuditRow>[] = [
    {
      key: 'action',
      header: 'Action',
      sortable: true,
      sortValue: (row) => row.action,
      render: (row) => <span className="font-mono text-white">{row.action}</span>,
    },
    {
      key: 'actor',
      header: 'Operator',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="text-zinc-200">{row.actorUsername}</span>
          <RoleBadge role={row.actorRole} />
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Target Resource',
      render: (row) => <span className="text-zinc-300">{row.target}</span>,
    },
    {
      key: 'ipAddress',
      header: 'Source IP',
      render: (row) => <span className="font-mono text-zinc-400">{row.ipAddress}</span>,
    },
    {
      key: 'createdAt',
      header: 'Timestamp',
      render: (row) => (
        <span className="font-mono text-zinc-400 tabular-nums">
          {new Date(row.createdAt).toLocaleString()}
        </span>
      ),
    },
  ];

  return (
    <PageTransition>
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Audit Logs</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Immutable administrative history stored in PostgreSQL.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={fetchLogs}
          >
            Refresh
          </Button>
        </div>

        <DataTable
          data={logs}
          columns={columns}
          loading={loading}
          keyExtractor={(row) => row.id}
          emptyTitle="No audit events yet"
          emptyDescription="Every administrative action writes a permanent audit entry."
          searchPlaceholder="Search action, operator, or target..."
          searchFilter={(row, q) =>
            row.action.toLowerCase().includes(q) ||
            row.actorUsername.toLowerCase().includes(q) ||
            row.target.toLowerCase().includes(q)
          }
        />
      </div>
    </PageTransition>
  );
}
