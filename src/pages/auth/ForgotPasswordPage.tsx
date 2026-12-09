import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Mail } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/Input';
import { useToast } from '@/src/context/ToastContext';
import { forgotPasswordFormSchema } from '@/src/lib/validation';

export function ForgotPasswordPage() {
  const { toast } = useToast();
  const [identifier, setIdentifier] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = forgotPasswordFormSchema.safeParse({ identifier });
    if (!parsed.success) {
      setError(parsed.error.flatten().fieldErrors.identifier?.[0]);
      return;
    }
    setError(undefined);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: parsed.data.identifier }),
      });
      const data = await res.json();
      setSentMessage(
        data.message ||
          'If a matching account exists, a single-use password reset link has been sent.'
      );
      toast({ title: 'Reset request processed', variant: 'info' });
    } catch {
      toast({ title: 'Request failed', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your username or recovery email to request a single-use reset link."
      footer={
        <div className="flex flex-col gap-2">
          <Link to="/recovery-reset" className="text-zinc-300 hover:text-white">
            Have a backup recovery code? Reset with code
          </Link>
          <Link to="/login" className="font-medium text-[#FF233F] hover:underline">
            Back to Sign In
          </Link>
        </div>
      }
    >
      {sentMessage && (
        <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {sentMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Username or Email"
          name="identifier"
          placeholder="drago_owner or you@domain.com"
          leftIcon={<Mail className="h-4 w-4" />}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          error={error}
        />

        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          className="w-full"
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          Send Reset Link
        </Button>

        <div className="border-t border-white/[0.08] pt-3 text-center">
          <Link to="/reset-password" className="text-xs text-zinc-400 hover:text-white">
            Already have a reset token? Enter it here
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}
