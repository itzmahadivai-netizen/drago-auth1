import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound, User } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/Input';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { useToast } from '@/src/context/ToastContext';
import { recoveryResetFormSchema } from '@/src/lib/validation';

export function RecoveryCodeResetPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [username, setUsername] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = recoveryResetFormSchema.safeParse({
      username,
      recoveryCode,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        username: fieldErrors.username?.[0],
        recoveryCode: fieldErrors.recoveryCode?.[0],
        password: fieldErrors.password?.[0],
        confirmPassword: fieldErrors.confirmPassword?.[0],
      });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/recovery-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: parsed.data.username,
          recoveryCode: parsed.data.recoveryCode,
          password: parsed.data.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Recovery failed.');
      toast({
        title: 'Password reset with recovery code',
        description: 'All active sessions were revoked. Sign in with your new password.',
        variant: 'success',
      });
      navigate('/login');
    } catch (err) {
      toast({
        title: 'Recovery failed',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Recover with backup code"
      subtitle="Use your username and one of the 8 single-use recovery codes saved at registration."
      footer={
        <Link to="/login" className="font-medium text-[#FF233F] hover:underline">
          Back to Sign In
        </Link>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Username"
          name="username"
          autoComplete="username"
          placeholder="drago_owner"
          leftIcon={<User className="h-4 w-4" />}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          error={errors.username}
        />

        <Input
          label="Recovery Code"
          name="recoveryCode"
          placeholder="DRG-8F4A-91C2"
          leftIcon={<KeyRound className="h-4 w-4" />}
          value={recoveryCode}
          onChange={(e) => setRecoveryCode(e.target.value)}
          error={errors.recoveryCode}
        />

        <PasswordInput
          label="New Password"
          name="password"
          autoComplete="new-password"
          placeholder="Enter any password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />

        <PasswordInput
          label="Confirm New Password"
          name="confirmPassword"
          autoComplete="new-password"
          placeholder="Re-enter password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={errors.confirmPassword}
        />

        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          className="w-full"
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          Reset Password with Code
        </Button>
      </form>
    </AuthLayout>
  );
}
