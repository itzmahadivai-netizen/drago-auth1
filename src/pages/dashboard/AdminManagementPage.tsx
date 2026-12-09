import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Shield } from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { RoleBadge } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { Input } from '@/src/components/ui/Input';
import { Modal } from '@/src/components/ui/Modal';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import type { UserRole } from '@/src/types';

interface StaffRow {
  id: string;
  username: string;
  role: UserRole;
  permissions: string[];
  status: string;
}

export function AdminManagementPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [availablePerms, setAvailablePerms] = useState<string[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'MODERATOR'>('MODERATOR');
  const [selectedPerms, setSelectedPerms] = useState<string[]>(['logs.view']);

  const fetchAdmins = useCallback(async () => {
    try {
      const res = await apiFetch<{
        admins: StaffRow[];
        availablePermissions: string[];
      }>('/api/admin/admins');
      setStaff(res.admins);
      setAvailablePerms(res.availablePermissions);
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  }, [apiFetch, toast]);

  useEffect(() => {
    fetchAdmins();
  }, [fetchAdmins]);

  const togglePerm = (perm: string) => {
    setSelectedPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleCreate = async () => {
    if (!username.trim() || password.length < 1) {
      toast({
        title: 'Invalid staff credentials',
        description: 'Username and password are required.',
        variant: 'error',
      });
      return;
    }
    try {
      await apiFetch('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify({
          username: username.trim(),
          password,
          role,
          permissions: selectedPerms,
        }),
      });
      setCreateOpen(false);
      setUsername('');
      setPassword('');
      await fetchAdmins();
      toast({ title: 'Operator created', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const toggleStatus = async (member: StaffRow) => {
    try {
      await apiFetch(`/api/admin/admins/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: member.status === 'active' ? 'suspended' : 'active',
        }),
      });
      await fetchAdmins();
      toast({ title: `Updated ${member.username}`, variant: 'info' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  return (
    <PageTransition>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Admin Management</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Manage ADMIN and MODERATOR operators with server-enforced RBAC permissions.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setCreateOpen(true)}
          >
            Add Staff Account
          </Button>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {staff.map((member) => (
            <Card key={member.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-[#FF233F]" />
                    <span className="font-display text-base font-semibold text-white">
                      {member.username}
                    </span>
                  </div>
                  <RoleBadge role={member.role} />
                </div>
                <p className="mt-2 text-xs text-zinc-400">
                  {member.role === 'OWNER'
                    ? 'Unrestricted platform authority (protected)'
                    : `${member.permissions.length} assigned permissions · ${member.status}`}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {member.permissions.slice(0, 6).map((perm) => (
                    <span
                      key={perm}
                      className="rounded border border-white/10 bg-[#080808] px-2 py-0.5 font-mono text-[11px] text-zinc-300"
                    >
                      {perm}
                    </span>
                  ))}
                  {member.permissions.length > 6 && (
                    <span className="px-1 text-[11px] text-zinc-500">
                      +{member.permissions.length - 6} more
                    </span>
                  )}
                </div>
              </div>
              {member.role !== 'OWNER' && (
                <div className="mt-4 flex gap-2 border-t border-white/[0.08] pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => toggleStatus(member)}
                  >
                    {member.status === 'active' ? 'Suspend' : 'Activate'}
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>

        <Modal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          title="Create Admin / Moderator"
          maxWidth="lg"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleCreate}>
                Create Operator
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Username"
                placeholder="mod_alex"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'ADMIN' | 'MODERATOR')}
                  className="drago-focus h-10 w-full rounded-lg border border-white/12 bg-[#0c0c0d] px-3 text-sm text-zinc-100"
                >
                  <option value="MODERATOR">MODERATOR</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
            </div>
            <PasswordInput
              label="Initial Password"
              placeholder="Enter any password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div>
              <p className="mb-2 text-xs font-medium text-zinc-300">Permissions</p>
              <div className="grid grid-cols-2 gap-2">
                {availablePerms.map((perm) => (
                  <label
                    key={perm}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-[#0c0c0d] px-3 py-2 text-xs text-zinc-200 hover:border-[#E50924]/45"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPerms.includes(perm)}
                      onChange={() => togglePerm(perm)}
                      className="accent-[#E50924]"
                    />
                    <span className="font-mono">{perm}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      </div>
    </PageTransition>
  );
}
