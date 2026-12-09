import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Clock,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  UserPlus,
  Wand2,
} from 'lucide-react';
import { DurationBuilder } from '@/src/components/common/DurationBuilder';
import { LiveCountdown } from '@/src/components/common/LiveCountdown';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge, RoleBadge, statusToBadgeProps } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { DataTable, type ColumnDef } from '@/src/components/ui/DataTable';
import { Input } from '@/src/components/ui/Input';
import { ConfirmDialog, Modal } from '@/src/components/ui/Modal';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import type { DurationPayload } from '@/src/lib/duration';
import type { UserRole } from '@/src/types';

interface ApiUser {
  id: string;
  username: string;
  email: string | null;
  role: UserRole;
  status: 'active' | 'suspended' | 'banned';
  appId: string | null;
  appName: string;
  expiresAt: string | null;
  subscriptionLevel: number;
  note: string | null;
  devicesCount: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

interface AppOption {
  id: string;
  name: string;
}

function generateStrongPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';
  const arr = new Uint8Array(14);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}

export function UsersPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [users, setUsers] = useState<ApiUser[]>([]);
  const [apps, setApps] = useState<AppOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Create User Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newAppId, setNewAppId] = useState('');
  const [newLevel, setNewLevel] = useState('1');
  const [newNote, setNewNote] = useState('');
  const [newDuration, setNewDuration] = useState<DurationPayload>({
    mode: 'days',
    amount: 30,
  });

  // Extend User Time Modal State
  const [extendTarget, setExtendTarget] = useState<ApiUser | null>(null);
  const [extendDuration, setExtendDuration] = useState<DurationPayload>({
    mode: 'days',
    amount: 7,
  });
  const [extending, setExtending] = useState(false);

  // Admin Reset Password Modal
  const [resetTarget, setResetTarget] = useState<ApiUser | null>(null);
  const [tempPassword, setTempPassword] = useState('');

  // Confirm Ban / Delete
  const [actionTarget, setActionTarget] = useState<{
    user: ApiUser;
    action: 'ban' | 'activate' | 'delete';
  } | null>(null);

  const fetchUsers = useCallback(async () => {
    try {
      const [uRes, aRes] = await Promise.all([
        apiFetch<{ users: ApiUser[] }>('/api/admin/users'),
        apiFetch<{ applications: AppOption[] }>('/api/admin/applications'),
      ]);
      setUsers(uRes.users);
      setApps(aRes.applications);
    } catch (err) {
      toast({
        title: 'Failed to load users',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, toast]);

  useEffect(() => {
    fetchUsers();
    const id = window.setInterval(fetchUsers, 10000);
    return () => window.clearInterval(id);
  }, [fetchUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || newPassword.length < 1) {
      toast({
        title: 'Check user credentials',
        description: 'Enter a username and password.',
        variant: 'error',
      });
      return;
    }

    setCreating(true);
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername.trim(),
          password: newPassword,
          email: newEmail.trim() || undefined,
          appId: newAppId || null,
          subscriptionLevel: Math.max(1, Number(newLevel) || 1),
          note: newNote.trim() || undefined,
          duration: newDuration,
        }),
      });
      setCreateOpen(false);
      setNewUsername('');
      setNewPassword('');
      setNewEmail('');
      setNewNote('');
      await fetchUsers();
      toast({
        title: `User ${newUsername.trim()} created`,
        description: 'Live expiry timer started on server.',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Failed to create user',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleExtendUser = async () => {
    if (!extendTarget) return;
    setExtending(true);
    try {
      await apiFetch(`/api/admin/users/${extendTarget.id}/extend`, {
        method: 'POST',
        body: JSON.stringify({ duration: extendDuration }),
      });
      setExtendTarget(null);
      await fetchUsers();
      toast({
        title: `Updated time for ${extendTarget.username}`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Failed to update duration',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setExtending(false);
    }
  };

  const handleAdminResetPassword = async () => {
    if (!resetTarget) return;
    try {
      await apiFetch(`/api/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ temporaryPassword: tempPassword }),
      });
      setResetTarget(null);
      setTempPassword('');
      toast({
        title: `Temporary password set for ${resetTarget.username}`,
        description: 'User must change password on next login.',
        variant: 'success',
      });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const handleActionConfirm = async () => {
    if (!actionTarget) return;
    try {
      if (actionTarget.action === 'delete') {
        await apiFetch(`/api/admin/users/${actionTarget.user.id}`, {
          method: 'DELETE',
        });
        toast({ title: `Deleted ${actionTarget.user.username}`, variant: 'warning' });
      } else {
        const status = actionTarget.action === 'ban' ? 'banned' : 'active';
        await apiFetch(`/api/admin/users/${actionTarget.user.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        toast({
          title: `${actionTarget.user.username} marked ${status}`,
          variant: 'info',
        });
      }
      await fetchUsers();
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const unlockUser = async (u: ApiUser) => {
    try {
      await apiFetch(`/api/admin/users/${u.id}/unlock`, { method: 'POST' });
      await fetchUsers();
      toast({ title: `Unlocked ${u.username}`, variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const columns: ColumnDef<ApiUser>[] = [
    {
      key: 'username',
      header: 'User',
      sortable: true,
      sortValue: (row) => row.username,
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.username}</p>
          <p className="text-[11px] text-zinc-500">
            {row.email || 'No email'} · Tier {row.subscriptionLevel}
          </p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => <RoleBadge role={row.role} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const badge = statusToBadgeProps(row.status);
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={badge.tone} icon={badge.icon}>
              {row.status}
            </Badge>
            {row.lockedUntil && new Date(row.lockedUntil) > new Date() && (
              <Badge tone="warning">Locked</Badge>
            )}
          </div>
        );
      },
    },
    {
      key: 'expiresAt',
      header: 'Time Remaining (Live)',
      sortable: true,
      sortValue: (row) => row.expiresAt ?? '9999-12-31',
      render: (row) => (
        <div>
          <LiveCountdown expiresAt={row.expiresAt} />
          {row.expiresAt && (
            <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
              {new Date(row.expiresAt).toLocaleString()}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'appName',
      header: 'App / Devices',
      render: (row) => (
        <div>
          <p className="text-zinc-200">{row.appName}</p>
          <p className="font-mono text-[11px] text-zinc-500">{row.devicesCount} devices</p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            title="Extend / Set User Time"
            onClick={() => {
              setExtendTarget(row);
              setExtendDuration({ mode: 'days', amount: 7 });
            }}
            className="drago-focus rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <Clock className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Admin Password Reset"
            onClick={() => {
              setResetTarget(row);
              setTempPassword(generateStrongPassword());
            }}
            className="drago-focus rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <KeyRound className="h-3.5 w-3.5" />
          </button>
          {row.lockedUntil && new Date(row.lockedUntil) > new Date() && (
            <button
              type="button"
              title="Unlock brute-force lock"
              onClick={() => unlockUser(row)}
              className="drago-focus rounded-md p-1.5 text-amber-300 hover:bg-white/10"
            >
              <Unlock className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={row.role === 'OWNER'}
            title={
              row.role === 'OWNER'
                ? 'OWNER protected'
                : row.status === 'banned'
                  ? 'Reactivate user'
                  : 'Ban user'
            }
            onClick={() =>
              setActionTarget({
                user: row,
                action: row.status === 'banned' ? 'activate' : 'ban',
              })
            }
            className="drago-focus rounded-md p-1.5 text-zinc-400 hover:bg-[#26090D] hover:text-[#FF233F] disabled:pointer-events-none disabled:opacity-30"
          >
            <Ban className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={row.role === 'OWNER'}
            title={row.role === 'OWNER' ? 'OWNER protected' : 'Delete user'}
            onClick={() => setActionTarget({ user: row, action: 'delete' })}
            className="drago-focus rounded-md p-1.5 text-zinc-400 hover:bg-[#26090D] hover:text-[#FF233F] disabled:pointer-events-none disabled:opacity-30"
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
            <h2 className="font-display text-xl font-bold text-white">Users</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Create users with exact Hours, Days, Years, or Date/Time limits and monitor live
              countdowns.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={fetchUsers}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<UserPlus className="h-4 w-4" />}
              onClick={() => {
                setNewPassword(generateStrongPassword());
                setCreateOpen(true);
              }}
            >
              Create User
            </Button>
          </div>
        </div>

        <DataTable
          data={users}
          columns={columns}
          loading={loading}
          keyExtractor={(row) => row.id}
          searchPlaceholder="Search username, email, or application..."
          searchFilter={(row, q) =>
            row.username.toLowerCase().includes(q) ||
            (row.email ?? '').toLowerCase().includes(q) ||
            row.appName.toLowerCase().includes(q)
          }
        />

        {/* Create User Modal */}
        <Modal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          title="Create User"
          description="Create an end-user directly with Hours, Days, Months, Years, or Exact Date & Time access."
          maxWidth="xl"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={creating}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={handleCreateUser}
              >
                Create User
              </Button>
            </>
          }
        >
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Username (Example: kuro_dev)"
                placeholder="kuro_dev"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
              />
              <Input
                label="Email (Optional · Example: user@domain.com)"
                type="email"
                placeholder="user@domain.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <PasswordInput
                  label="Password (Any length)"
                  placeholder="Enter any password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  leftIcon={<Wand2 className="h-3.5 w-3.5" />}
                  onClick={() => setNewPassword(generateStrongPassword())}
                >
                  Generate
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Application
                </label>
                <select
                  value={newAppId}
                  onChange={(e) => setNewAppId(e.target.value)}
                  className="drago-focus h-10 w-full rounded-lg border border-white/12 bg-[#0c0c0d] px-3 text-sm text-zinc-100"
                >
                  <option value="">Global (All Apps)</option>
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="Subscription Level"
                type="number"
                min={1}
                max={100}
                value={newLevel}
                onChange={(e) => setNewLevel(e.target.value)}
              />
              <Input
                label="Note (Example: VIP seat)"
                placeholder="Optional note"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
              />
            </div>

            <DurationBuilder value={newDuration} onChange={setNewDuration} />
          </form>
        </Modal>

        {/* Extend / Set Time Modal */}
        <Modal
          open={Boolean(extendTarget)}
          onClose={() => setExtendTarget(null)}
          title={`Extend / Set Time — ${extendTarget?.username ?? ''}`}
          description="Adds time on top of remaining balance, or sets an exact expiration date & time."
          maxWidth="lg"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setExtendTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={extending}
                onClick={handleExtendUser}
              >
                Apply Duration
              </Button>
            </>
          }
        >
          <DurationBuilder value={extendDuration} onChange={setExtendDuration} />
        </Modal>

        {/* Admin Temporary Password Modal */}
        <Modal
          open={Boolean(resetTarget)}
          onClose={() => setResetTarget(null)}
          title={`Set Temporary Password — ${resetTarget?.username ?? ''}`}
          description="Forces the user to change this password at next sign in."
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleAdminResetPassword}>
                Set Temporary Password
              </Button>
            </>
          }
        >
          <PasswordInput
            label="Temporary Password"
            placeholder="Enter any temporary password"
            value={tempPassword}
            onChange={(e) => setTempPassword(e.target.value)}
          />
        </Modal>

        <ConfirmDialog
          open={Boolean(actionTarget)}
          onClose={() => setActionTarget(null)}
          onConfirm={handleActionConfirm}
          title={
            actionTarget?.action === 'delete'
              ? `Delete ${actionTarget.user.username}?`
              : actionTarget?.action === 'ban'
                ? `Ban ${actionTarget.user.username}?`
                : `Reactivate ${actionTarget?.user.username}?`
          }
          description="This updates the live PostgreSQL user record immediately."
          confirmLabel={
            actionTarget?.action === 'delete'
              ? 'Delete User'
              : actionTarget?.action === 'ban'
                ? 'Ban User'
                : 'Activate User'
          }
          danger={actionTarget?.action !== 'activate'}
        />
      </div>
    </PageTransition>
  );
}
