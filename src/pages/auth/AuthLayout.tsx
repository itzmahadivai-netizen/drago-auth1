import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BrandLogo } from '@/src/components/common/BrandLogo';
import { PageTransition } from '@/src/components/common/PageTransition';
import { ParticleBackground } from '@/src/components/common/ParticleBackground';
import { GlassPanel } from '@/src/components/ui/Card';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <PageTransition>
      <div className="relative flex min-h-screen flex-col justify-between bg-[#080808] px-4 py-8 text-zinc-100 sm:px-6">
        <ParticleBackground intensity="subtle" />

        <div className="relative z-10 mx-auto flex w-full max-w-md items-center justify-between">
          <Link to="/" className="drago-focus rounded-lg">
            <BrandLogo size="md" />
          </Link>
          <Link
            to="/"
            className="drago-focus inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>

        <main className="relative z-10 mx-auto my-8 w-full max-w-md">
          <GlassPanel padding="lg" className="border-white/[0.1]">
            <div className="mb-6">
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                {title}
              </h1>
              <p className="mt-1.5 text-sm text-zinc-400">{subtitle}</p>
            </div>
            {children}
          </GlassPanel>

          {footer && <div className="mt-5 text-center text-xs text-zinc-400">{footer}</div>}
        </main>

        <div className="relative z-10 text-center text-xs text-zinc-500">
          Username & password authentication only · Protected by Argon2id
        </div>
      </div>
    </PageTransition>
  );
}
