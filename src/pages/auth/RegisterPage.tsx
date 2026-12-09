import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Copy, Mail, ShieldAlert, User } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/Input';
import { Modal } from '@/src/components/ui/Modal';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import { registerFormSchema } from '@/src/lib/validation';

export function RegisterPage() {
  const navigate = useNavigate();
  const { register, needsInitialOwner } = useAuth();
  const { toast } = useToast();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = registerFormSchema.safeParse({
      username,
      email,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        username: fieldErrors.username?.[0],
        email: fieldErrors.email?.[0],
        password: fieldErrors.password?.[0],
        confirmPassword: fieldErrors.confirmPassword?.[0],
      });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await register({
        username: parsed.data.username,
        email: parsed.data.email,
        password: parsed.data.password,
      });
      toast({
        title: needsInitialOwner ? 'OWNER account created' : 'Account created',
        variant: 'success',
      });
      if (res.recoveryCodes.length > 0) {
        setRecoveryCodes(res.recoveryCodes);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      toast({
        title: 'Registration failed',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={needsInitialOwner ? 'Create initial OWNER account' : 'Create your account'}
      subtitle="Email is private and used strictly for password resets and security alerts."
      footer={
        <span>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-[#FF233F] hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Username"
          name="username"
          autoComplete="username"
          placeholder="Enter any username"
          hint="Any username you choose (no length or character limits)."
          leftIcon={<User className="h-4 w-4" />}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          error={errors.username}
        />

        <Input
          label="Recovery Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="e.g. you@domain.com"
          leftIcon={<Mail className="h-4 w-4" />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />

        <PasswordInput
          label="Password"
          name="password"
          autoComplete="new-password"
          placeholder="Enter any password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />

        <PasswordInput
          label="Confirm Password"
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
          className="mt-2 w-full"
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          {needsInitialOwner ? 'Create OWNER & Enter Console' : 'Create Account'}
        </Button>
      </form>

      <Modal
        open={Boolean(recoveryCodes)}
        onClose={() => navigate('/dashboard')}
        title="Save Your 8 Recovery Codes"
        description="Shown ONCE only. Store these offline to recover your account if email is unavailable."
        footer={
          <>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Copy className="h-3.5 w-3.5" />}
              onClick={() => {
                if (recoveryCodes) {
                  navigator.clipboard?.writeText(recoveryCodes.join('\n'));
                  toast({ title: 'Recovery codes copied', variant: 'info' });
                }
              }}
            >
              Copy All
            </Button>
            <Button size="sm" variant="primary" onClick={() => navigate('/dashboard')}>
              I Saved Them — Continue
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Each code works once and is stored on the server strictly as a hash.</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {recoveryCodes?.map((code) => (
              <div
                key={code}
                className="rounded-lg border border-white/10 bg-[#080808] px-3 py-2 text-center font-mono text-xs text-white"
              >
                {code}
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </AuthLayout>
  );
}
