import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Key } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/Input';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { useToast } from '@/src/context/ToastContext';
import { resetPasswordFormSchema } from '@/src/lib/validation';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = resetPasswordFormSchema.safeParse({
      token,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        token: fieldErrors.token?.[0],
        password: fieldErrors.password?.[0],
        confirmPassword: fieldErrors.confirmPassword?.[0],
      });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: parsed.data.token,
          password: parsed.data.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reset failed.');
      toast({
        title: 'Password updated',
        description: 'All previous sessions were revoked. Please sign in.',
        variant: 'success',
      });
      navigate('/login');
    } catch (err) {
      toast({
        title: 'Reset failed',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Provide the single-use reset token from your email and choose a new password."
      footer={
        <Link to="/login" className="font-medium text-[#FF233F] hover:underline">
          Back to Sign In
        </Link>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Reset Token"
          name="token"
          placeholder="Paste 32-byte reset token"
          leftIcon={<Key className="h-4 w-4" />}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          error={errors.token}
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
          Update Password
        </Button>
      </form>
    </AuthLayout>
  );
}
