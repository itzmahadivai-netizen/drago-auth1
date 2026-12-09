import React, { useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { LiveCountdown } from '@/src/components/common/LiveCountdown';
import { PageTransition } from '@/src/components/common/PageTransition';
import { RoleBadge } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { Input } from '@/src/components/ui/Input';
import { Modal } from '@/src/components/ui/Modal';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

export function ProfilePage() {
  const { user, apiFetch } = useAuth();
  const { toast } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 1) {
      toast({ title: 'Enter a new password', variant: 'error' });
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      toast({
        title: 'Password updated',
        description: 'All other browser sessions were revoked.',
        variant: 'success',
      });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateCodes = async () => {
    try {
      const res = await apiFetch<{ recoveryCodes: string[] }>(
        '/api/auth/recovery-codes/regenerate',
        { method: 'POST' }
      );
      setCodes(res.recoveryCodes);
      toast({ title: 'Generated 8 fresh recovery codes', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Profile & Recovery</h2>
          <p className="mt-1 text-xs text-zinc-400">
            Manage account credentials and single-use backup recovery codes.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">
                Account Identity
              </h3>
              {user && <RoleBadge role={user.role} />}
            </div>
            <Input label="Username" value={user?.username ?? ''} disabled />
            <Input
              label="Private Recovery Email"
              value={user?.email ?? 'Not configured'}
              disabled
            />
            {user?.expiresAt && (
              <div className="rounded-lg border border-white/10 bg-[#0c0c0d] px-3 py-2 text-xs">
                <span className="text-zinc-400">Time Remaining: </span>
                <LiveCountdown expiresAt={user.expiresAt} />
              </div>
            )}
          </Card>

          <Card>
            <h3 className="font-display text-sm font-semibold text-white">
              Change Password
            </h3>
            <form onSubmit={handlePasswordChange} className="mt-4 space-y-4">
              <PasswordInput
                label="Current Password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <PasswordInput
                label="New Password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <Button type="submit" variant="primary" size="sm" loading={saving}>
                Update Password
              </Button>
            </form>
          </Card>
        </div>

        <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              8 One-Time Recovery Codes
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Regenerating invalidates all previous codes and reveals 8 new single-use codes
              once.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={handleRegenerateCodes}
          >
            Regenerate Codes
          </Button>
        </Card>

        <Modal
          open={Boolean(codes)}
          onClose={() => setCodes(null)}
          title="New One-Time Recovery Codes"
          description="Save these offline now. Only hashes are persisted."
          footer={
            <>
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Copy className="h-3.5 w-3.5" />}
                onClick={() => {
                  if (codes) {
                    navigator.clipboard?.writeText(codes.join('\n'));
                    toast({ title: 'Codes copied', variant: 'info' });
                  }
                }}
              >
                Copy All
              </Button>
              <Button size="sm" variant="primary" onClick={() => setCodes(null)}>
                Done
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-2">
            {codes?.map((code) => (
              <div
                key={code}
                className="rounded-lg border border-white/10 bg-[#080808] px-3 py-2 text-center font-mono text-xs text-white"
              >
                {code}
              </div>
            ))}
          </div>
        </Modal>
      </div>
    </PageTransition>
  );
}
