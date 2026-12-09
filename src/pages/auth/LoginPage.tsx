import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, User } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/Input';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import { loginFormSchema } from '@/src/lib/validation';

export function LoginPage() {
  const navigate = useNavigate();
  const { login, needsInitialOwner } = useAuth();
  const { toast } = useToast();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = loginFormSchema.safeParse({ username, password });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        username: fieldErrors.username?.[0],
        password: fieldErrors.password?.[0],
      });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await login(parsed.data.username, parsed.data.password);
      toast({ title: 'Signed in successfully', variant: 'success' });
      navigate('/dashboard');
    } catch (err) {
      toast({
        title: 'Sign in failed',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in to DRAGO AUTH"
      subtitle="Enter your username and password to access your console."
      footer={
        <span>
          New to DRAGO AUTH?{' '}
          <Link to="/register" className="font-medium text-[#FF233F] hover:underline">
            Create an account
          </Link>
        </span>
      }
    >
      {needsInitialOwner && (
        <div className="mb-4 rounded-lg border border-[#E50924]/45 bg-[#26090D]/80 p-3.5 text-xs text-zinc-200">
          <div className="flex items-center gap-2 font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-[#FF233F]" />
            Initial OWNER Setup Required
          </div>
          <p className="mt-1 leading-relaxed text-zinc-300">
            No owner account exists yet. Register the first account to claim the OWNER
            role and unlock the full real-time console.
          </p>
          <Link to="/register" className="mt-2.5 inline-block">
            <Button size="sm" variant="primary">
              Create Owner Account
            </Button>
          </Link>
        </div>
      )}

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

        <div className="space-y-1.5">
          <PasswordInput
            label="Password"
            name="password"
            autoComplete="current-password"
            placeholder="••••••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <div className="flex items-center justify-between pt-1 text-xs">
            <Link
              to="/recovery-reset"
              className="text-zinc-400 transition-colors hover:text-zinc-200"
            >
              Use recovery code
            </Link>
            <Link
              to="/forgot-password"
              className="font-medium text-[#FF233F] transition-colors hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          className="mt-2 w-full"
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          Sign In
        </Button>
      </form>
    </AuthLayout>
  );
}
