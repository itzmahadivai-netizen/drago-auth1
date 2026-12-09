import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard, dragoChartTheme } from '@/src/components/charts/ChartCard';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge, statusToBadgeProps } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface OverviewResponse {
  metrics: {
    activeLicenses: number;
    totalLicenses: number;
    activeUsers: number;
    totalUsers: number;
    applicationsCount: number;
    verifications24h: number;
    blockedAttempts24h: number;
  };
  verificationSeries: { day: string; verified: number; rejected: number }[];
  licenseBreakdown: { name: string; value: number; color: string }[];
  recentSecurityEvents: {
    id: string;
    type: string;
    severity: string;
    sourceIp: string;
    detail: string;
    createdAt: string;
  }[];
  recentAuditLogs: {
    id: string;
    actorUsername: string;
    actorRole: string;
    action: string;
    target: string;
    createdAt: string;
  }[];
  syncedAt: string;
}

export function OverviewPage() {
  const { apiFetch, user } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchOverview = useCallback(
    async (silent = false) => {
      if (user?.role === 'USER') {
        setLoading(false);
        return;
      }
      try {
        const res = await apiFetch<OverviewResponse>('/api/admin/overview');
        setData(res);
      } catch (err) {
        if (!silent) {
          toast({
            title: 'Failed to load live overview',
            description: (err as Error).message,
            variant: 'error',
          });
        }
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, toast, user?.role]
  );

  useEffect(() => {
    fetchOverview(false);
    const id = window.setInterval(() => fetchOverview(true), 10000);
    return () => window.clearInterval(id);
  }, [fetchOverview]);

  if (user?.role === 'USER') {
    return (
      <PageTransition>
        <Card>
          <h2 className="font-display text-xl font-bold text-white">
            Welcome, {user.username}
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            You are signed in as a standard user. Visit Profile or Sessions from the sidebar
            to manage your credentials, recovery codes, and active devices.
          </p>
        </Card>
      </PageTransition>
    );
  }

  const metrics = data?.metrics;
  const stats = [
    {
      label: 'Active Licenses',
      value: (metrics?.activeLicenses ?? 0).toLocaleString(),
      delta: `${metrics?.totalLicenses ?? 0} total issued`,
      icon: <KeyRound className="h-4 w-4 text-[#FF233F]" />,
    },
    {
      label: 'Active Users',
      value: (metrics?.activeUsers ?? 0).toLocaleString(),
      delta: `${metrics?.totalUsers ?? 0} total accounts`,
      icon: <Users className="h-4 w-4 text-zinc-300" />,
    },
    {
      label: 'SDK Verifications (24h)',
      value: (metrics?.verifications24h ?? 0).toLocaleString(),
      delta: `${metrics?.applicationsCount ?? 0} registered apps`,
      icon: <Activity className="h-4 w-4 text-emerald-400" />,
    },
    {
      label: 'Blocked Attempts (24h)',
      value: (metrics?.blockedAttempts24h ?? 0).toLocaleString(),
      delta: 'Live DB firewall events',
      icon: <ShieldAlert className="h-4 w-4 text-amber-400" />,
    },
  ];

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              Security & Licensing Overview
            </h2>
            <p className="mt-1 font-mono text-xs text-zinc-400 tabular-nums">
              {data?.syncedAt
                ? `Live PostgreSQL sync · ${new Date(data.syncedAt).toLocaleTimeString()}`
                : 'Connecting to database...'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => fetchOverview(false)}
            >
              Sync Now
            </Button>
            <Link to="/dashboard/users">
              <Button
                size="sm"
                variant="primary"
                rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
              >
                Create User
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <Card key={stat.label} interactive>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">{stat.label}</span>
                {stat.icon}
              </div>
              {loading ? (
                <Skeleton className="mt-3 h-8 w-24" />
              ) : (
                <p className="mt-3 font-mono text-2xl font-bold text-white tabular-nums">
                  {stat.value}
                </p>
              )}
              <p className="mt-1 text-xs text-zinc-500">{stat.delta}</p>
            </Card>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ChartCard
              title="SDK Verification Throughput (7 Days)"
              subtitle="Live verified vs rejected API requests"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.verificationSeries ?? []}>
                  <defs>
                    <linearGradient id="dragoVerifiedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#E50924" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#E50924" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={dragoChartTheme.gridStroke} />
                  <XAxis dataKey="day" stroke={dragoChartTheme.axisStroke} fontSize={12} />
                  <YAxis stroke={dragoChartTheme.axisStroke} fontSize={12} allowDecimals={false} />
                  <Tooltip contentStyle={dragoChartTheme.tooltipStyle} />
                  <Area
                    type="monotone"
                    dataKey="verified"
                    name="Verified"
                    stroke="#FF233F"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#dragoVerifiedGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="rejected"
                    name="Rejected"
                    stroke="#f59e0b"
                    strokeWidth={1.5}
                    fillOpacity={0}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <ChartCard title="License State Distribution" subtitle="Real database counts">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data?.licenseBreakdown ?? []}
                layout="vertical"
                margin={{ left: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={dragoChartTheme.gridStroke} />
                <XAxis
                  type="number"
                  stroke={dragoChartTheme.axisStroke}
                  fontSize={12}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke={dragoChartTheme.axisStroke}
                  fontSize={12}
                  width={78}
                />
                <Tooltip contentStyle={dragoChartTheme.tooltipStyle} />
                <Bar dataKey="value" name="Keys" radius={[0, 4, 4, 0]}>
                  {(data?.licenseBreakdown ?? []).map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card padding="none">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <h3 className="font-display text-sm font-semibold text-white">
                Recent Security Events
              </h3>
              <Link
                to="/dashboard/security"
                className="text-xs font-medium text-[#FF233F] hover:underline"
              >
                Security Center
              </Link>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {(data?.recentSecurityEvents ?? []).length === 0 ? (
                <p className="px-5 py-6 text-xs text-zinc-500">
                  No security alerts recorded yet.
                </p>
              ) : (
                data?.recentSecurityEvents.map((ev) => {
                  const badge = statusToBadgeProps(ev.severity);
                  return (
                    <div key={ev.id} className="px-5 py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-white">{ev.type}</p>
                        <Badge tone={badge.tone} icon={badge.icon}>
                          {ev.severity}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-zinc-400">{ev.detail}</p>
                      <p className="mt-1.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                        {ev.sourceIp} · {new Date(ev.createdAt).toLocaleString()}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          <Card padding="none">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <h3 className="font-display text-sm font-semibold text-white">
                Recent Admin Audit Trail
              </h3>
              <Link
                to="/dashboard/audit-logs"
                className="text-xs font-medium text-[#FF233F] hover:underline"
              >
                View all logs
              </Link>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {(data?.recentAuditLogs ?? []).length === 0 ? (
                <p className="px-5 py-6 text-xs text-zinc-500">
                  No admin actions recorded yet.
                </p>
              ) : (
                data?.recentAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-mono text-xs font-medium text-zinc-100">
                        {log.action}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {log.actorUsername} ({log.actorRole}) → {log.target}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </PageTransition>
  );
}
