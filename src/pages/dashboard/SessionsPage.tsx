import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, Monitor } from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { ConfirmDialog } from '@/src/components/ui/Modal';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface SessionRow {
  id: string;
  ipAddress: string;
  userAgent: string;
  lastActiveAt: string;
  current: boolean;
}

interface HistoryRow {
  id: string;
  ipAddress: string;
  userAgent: string;
  success: boolean;
  reason: string | null;
  createdAt: string;
}

export function SessionsPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [revokeAllOpen, setRevokeAllOpen] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const [sRes, hRes] = await Promise.all([
        apiFetch<{ sessions: SessionRow[] }>('/api/auth/sessions'),
        apiFetch<{ history: HistoryRow[] }>('/api/auth/login-history'),
      ]);
      setSessions(sRes.sessions);
      setHistory(hRes.history);
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  }, [apiFetch, toast]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const revokeOne = async (id: string) => {
    try {
      await apiFetch(`/api/auth/sessions/${id}`, { method: 'DELETE' });
      await loadSessions();
      toast({ title: 'Session revoked', variant: 'info' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const revokeAllOthers = async () => {
    try {
      await apiFetch('/api/auth/sessions/revoke-others', { method: 'POST' });
      await loadSessions();
      toast({ title: 'All other sessions revoked', variant: 'warning' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Active Sessions</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Live rotating refresh token sessions and recent login history.
            </p>
          </div>
          <Button
            size="sm"
            variant="danger"
            leftIcon={<LogOut className="h-3.5 w-3.5" />}
            onClick={() => setRevokeAllOpen(true)}
          >
            Revoke Other Sessions
          </Button>
        </div>

        <div className="space-y-3">
          {sessions.map((session) => (
            <Card
              key={session.id}
              className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0c0c0d] text-zinc-300">
                  <Monitor className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-white">
                      {session.userAgent.slice(0, 64)}
                    </p>
                    {session.current && <Badge tone="active">Current Session</Badge>}
                  </div>
                  <p className="mt-1 font-mono text-xs text-zinc-400">
                    {session.ipAddress} · Last active{' '}
                    {new Date(session.lastActiveAt).toLocaleString()}
                  </p>
                </div>
              </div>
              {!session.current && (
                <Button size="sm" variant="outline" onClick={() => revokeOne(session.id)}>
                  Revoke
                </Button>
              )}
            </Card>
          ))}
        </div>

        <Card padding="none">
          <div className="border-b border-white/[0.08] px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Recent Login History
            </h3>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-1 px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <span className={item.success ? 'text-emerald-400' : 'text-[#FF6B7D]'}>
                    {item.success ? 'Success' : `Failed (${item.reason || 'rejected'})`}
                  </span>
                  <span className="ml-2 font-mono text-zinc-400">{item.ipAddress}</span>
                </div>
                <span className="font-mono text-zinc-500 tabular-nums">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <ConfirmDialog
          open={revokeAllOpen}
          onClose={() => setRevokeAllOpen(false)}
          onConfirm={revokeAllOthers}
          title="Revoke all other sessions?"
          description="Every refresh token family except your current browser session will be invalidated."
          confirmLabel="Revoke All"
        />
      </div>
    </PageTransition>
  );
}
