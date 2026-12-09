import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge, statusToBadgeProps } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { DataTable, type ColumnDef } from '@/src/components/ui/DataTable';
import { Tabs } from '@/src/components/ui/Tabs';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface ApiLogRow {
  id: string;
  endpoint: string;
  method: string;
  appName: string;
  statusCode: number;
  latencyMs: number;
  ipAddress: string;
  createdAt: string;
  outcome: 'verified' | 'rejected' | 'rate_limited';
}

export function ApiLogsPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [logs, setLogs] = useState<ApiLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | ApiLogRow['outcome']>('all');

  const fetchLogs = useCallback(async () => {
    try {
      const res = await apiFetch<{ logs: ApiLogRow[] }>('/api/admin/api-logs');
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

  const rows =
    filter === 'all' ? logs : logs.filter((item) => item.outcome === filter);

  const columns: ColumnDef<ApiLogRow>[] = [
    {
      key: 'endpoint',
      header: 'Endpoint',
      render: (row) => (
        <span className="font-mono text-white">
          {row.method} {row.endpoint}
        </span>
      ),
    },
    {
      key: 'appName',
      header: 'Application',
      render: (row) => <span className="text-zinc-300">{row.appName}</span>,
    },
    {
      key: 'statusCode',
      header: 'HTTP',
      align: 'right',
      render: (row) => <span className="font-mono">{row.statusCode}</span>,
    },
    {
      key: 'latencyMs',
      header: 'Latency',
      align: 'right',
      render: (row) => <span className="font-mono text-zinc-300">{row.latencyMs} ms</span>,
    },
    {
      key: 'outcome',
      header: 'Outcome',
      render: (row) => {
        const badge = statusToBadgeProps(row.outcome);
        return (
          <Badge tone={badge.tone} icon={badge.icon}>
            {row.outcome.replace('_', ' ')}
          </Badge>
        );
      },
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
            <h2 className="font-display text-xl font-bold text-white">API Logs</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Live request telemetry across /api/v1 client endpoints.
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

        <Tabs
          activeId={filter}
          onChange={(id) => setFilter(id as typeof filter)}
          items={[
            { id: 'all', label: 'All Calls', count: logs.length },
            { id: 'verified', label: 'Verified' },
            { id: 'rejected', label: 'Rejected' },
            { id: 'rate_limited', label: 'Rate Limited' },
          ]}
        />

        <DataTable
          data={rows}
          columns={columns}
          loading={loading}
          keyExtractor={(row) => row.id}
          emptyTitle="No API calls recorded yet"
          emptyDescription="SDK calls to /api/v1/init, /login, and /license appear here in real time."
          searchPlaceholder="Search endpoint, app, or IP..."
          searchFilter={(row, q) =>
            row.endpoint.toLowerCase().includes(q) ||
            row.appName.toLowerCase().includes(q) ||
            row.ipAddress.includes(q)
          }
          onResetFilters={() => setFilter('all')}
        />
      </div>
    </PageTransition>
  );
}
