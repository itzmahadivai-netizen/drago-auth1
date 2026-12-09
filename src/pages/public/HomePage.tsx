import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Cpu,
  KeyRound,
  LockKeyhole,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { BrandLogo } from '@/src/components/common/BrandLogo';
import { PageTransition } from '@/src/components/common/PageTransition';
import { ParticleBackground } from '@/src/components/common/ParticleBackground';
import { MarketingNavbar } from '@/src/components/layout/MarketingNavbar';
import { Button } from '@/src/components/ui/Button';
import { Card, GlassPanel } from '@/src/components/ui/Card';

const FAQ_ITEMS = [
  {
    q: 'How are license keys and passwords stored?',
    a: 'User passwords are hashed with Argon2id and never stored in plaintext. License keys, reset tokens, recovery codes, and refresh tokens are stored strictly as cryptographic hashes alongside a short display prefix.',
  },
  {
    q: 'Can client binaries bypass the SDK verification check?',
    a: 'Any code running on a user device can be inspected locally. DRAGO AUTH pairs HMAC-SHA256 replay-protected requests with Ed25519 signed server responses, and recommends delivering sensitive configuration or payloads from the server only after verification succeeds.',
  },
  {
    q: 'What infrastructure is required to self-host DRAGO AUTH?',
    a: 'The entire platform runs statelessly on Vercel Hobby serverless functions paired with Neon PostgreSQL free tier. Rate limits, nonces, and token families persist in Postgres without background daemons.',
  },
  {
    q: 'How does password recovery work without social or phone login?',
    a: 'Accounts authenticate exclusively with username and password. Recovery supports single-use email links, 8 one-time recovery codes generated per account, admin-assisted temporary resets, and an owner CLI emergency reset script.',
  },
];

const SDK_SNIPPET = `import { DragoClient } from '@drago-auth/sdk';

const drago = new DragoClient({
  appId: 'drg_live_98a41f0e2c',
  publicKey: process.env.DRAGO_ED25519_PUBLIC_KEY,
  endpoint: 'https://auth.yourdomain.com/api/v1',
});

const session = await drago.init();
const license = await drago.activateLicense({
  key: 'DRAGO-9A4F2-7B10E-4C81A-X8K1Q',
  hwid: drago.getMachineFingerprint(),
});

if (license.verified && license.signatureValid) {
  console.log('Authorized until:', license.expiresAt ?? 'Lifetime');
}`;

export function HomePage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [billingCycle, setBillingCycle] = useState<'self_hosted' | 'managed'>('self_hosted');

  return (
    <PageTransition>
      <div className="relative min-h-screen bg-[#080808] text-zinc-100">
        <ParticleBackground intensity="hero" />
        <MarketingNavbar />

        <main className="relative z-10">
          {/* Hero Section */}
          <section className="mx-auto max-w-7xl px-4 pt-16 pb-20 sm:px-6 lg:px-8 lg:pt-24 lg:pb-28">
            <div className="grid items-stretch gap-12 lg:grid-cols-12">
              <div className="flex flex-col justify-center lg:col-span-7">
                <p className="text-xs font-medium tracking-wide text-[#FF233F]">
                  Self-Hosted Software Licensing & Access Control
                </p>
                <h1
                  style={{ textWrap: 'balance' }}
                  className="mt-4 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]"
                >
                  Server-verified licensing for software you actually control.
                </h1>
                <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
                  Issue hashed license keys, bind hardware fingerprints, rotate refresh tokens,
                  and sign every client response with Ed25519—running cleanly on Vercel and Neon
                  PostgreSQL.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <Link to="/dashboard">
                    <Button size="lg" variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                      Open Admin Console
                    </Button>
                  </Link>
                  <Link to="/register">
                    <Button size="lg" variant="outline">
                      Create Account
                    </Button>
                  </Link>
                </div>

                <div className="mt-10 grid grid-cols-2 gap-6 border-t border-white/[0.08] pt-6 sm:grid-cols-3">
                  <div>
                    <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                      Argon2id
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">Memory-hard credential hashing</p>
                  </div>
                  <div>
                    <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                      Ed25519
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">Signed API response payloads</p>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                      9 SDKs
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">C++, C#, Python, Go, Rust & TS</p>
                  </div>
                </div>
              </div>

              {/* Right Column: Signed Payload Preview */}
              <div className="flex lg:col-span-5">
                <GlassPanel
                  padding="none"
                  className="flex w-full flex-col justify-between overflow-hidden border-[#E50924]/25"
                >
                  <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#14090b]/80 px-4 py-3">
                    <span className="font-mono text-xs text-zinc-300">
                      verify-session.ts
                    </span>
                    <span className="text-xs text-zinc-500">HMAC + Ed25519</span>
                  </div>
                  <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed text-zinc-200">
                    <code>{SDK_SNIPPET}</code>
                  </pre>
                  <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-t border-white/[0.08] bg-[#0c0a0b] text-xs">
                    <div className="px-4 py-3">
                      <span className="block text-zinc-500">Nonce Skew</span>
                      <span className="mt-0.5 block font-mono font-medium text-zinc-200 tabular-nums">
                        ±30 sec
                      </span>
                    </div>
                    <div className="px-4 py-3">
                      <span className="block text-zinc-500">Access TTL</span>
                      <span className="mt-0.5 block font-mono font-medium text-zinc-200 tabular-nums">
                        15 min
                      </span>
                    </div>
                    <div className="px-4 py-3">
                      <span className="block text-zinc-500">Key Storage</span>
                      <span className="mt-0.5 block font-mono font-medium text-zinc-200">
                        SHA-256
                      </span>
                    </div>
                  </div>
                </GlassPanel>
              </div>
            </div>
          </section>

          {/* Features Asymmetric Bento Grid */}
          <section
            id="features"
            className="mx-auto max-w-7xl border-t border-white/[0.08] px-4 py-20 sm:px-6 lg:px-8"
          >
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#FF233F]">Core Capabilities</p>
              <h2
                style={{ textWrap: 'balance' }}
                className="mt-2 font-display text-3xl font-bold tracking-tight text-white"
              >
                Built for strict server authority and zero plaintext leaks.
              </h2>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              <Card interactive className="md:col-span-2 flex flex-col justify-between">
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E50924]/35 bg-[#26090D] text-[#FF233F]">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 font-display text-xl font-semibold text-white">
                    Atomic License Lifecycle & Bulk Generation
                  </h3>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
                    Generate up to 1,000 keys in a single database transaction with custom prefixes
                    and CSV export shown once. Plaintext keys are never persisted—only SHA-256
                    digests and masked prefixes. Row-level locking prevents concurrent double
                    activations.
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/[0.07] pt-4 text-xs text-zinc-400">
                  <span>Trial, Subscription & Lifetime</span>
                  <span>·</span>
                  <span>Ban, Suspend, Extend & Transfer</span>
                  <span>·</span>
                  <span>Full Audit Trail</span>
                </div>
              </Card>

              <Card interactive>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#1a1516] text-zinc-200">
                  <Cpu className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-lg font-semibold text-white">
                  Hardware Fingerprint Binding
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  Bind keys on first activation with per-application device caps, cooldown-enforced
                  HWID resets, and instant device revocation from the console.
                </p>
              </Card>

              <Card interactive>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#1a1516] text-zinc-200">
                  <LockKeyhole className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-lg font-semibold text-white">
                  Rotating Token Families
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  15-minute memory-only JWT access tokens paired with httpOnly rotating refresh
                  cookies. Reusing a rotated token revokes the entire session family.
                </p>
              </Card>

              <Card interactive className="md:col-span-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E50924]/35 bg-[#26090D] text-[#FF233F]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-xl font-semibold text-white">
                  Postgres-Backed Firewall & Replay Protection
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
                  Stateless serverless rate limiting, IP allow/block rules with expiration,
                  per-username exponential brute-force lockouts, and nonce replay prevention—all
                  persisted in Neon PostgreSQL. Owner accounts can never be auto-blocked.
                </p>
              </Card>
            </div>
          </section>

          {/* How It Works */}
          <section
            id="how-it-works"
            className="mx-auto max-w-7xl border-t border-white/[0.08] px-4 py-20 sm:px-6 lg:px-8"
          >
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#FF233F]">Protocol Architecture</p>
              <h2
                style={{ textWrap: 'balance' }}
                className="mt-2 font-display text-3xl font-bold tracking-tight text-white"
              >
                Four deterministic steps from client launch to verified execution.
              </h2>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  step: '01. Initialize Session',
                  desc: 'Client calls /api/v1/init with its public App ID to obtain a short-lived session token and ephemeral HMAC key.',
                },
                {
                  step: '02. Sign Request',
                  desc: 'Every subsequent call includes a UTC timestamp, single-use random nonce, and HMAC-SHA256 request digest.',
                },
                {
                  step: '03. Enforce Server State',
                  desc: 'Hono API validates nonce uniqueness, license status, expiry, and HWID binding inside a Neon transaction.',
                },
                {
                  step: '04. Verify Response',
                  desc: 'Server signs the JSON payload with its private Ed25519 key; the SDK verifies the signature with its embedded public key.',
                },
              ].map((item) => (
                <Card key={item.step}>
                  <h3 className="font-display text-base font-semibold text-white">
                    {item.step}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.desc}</p>
                </Card>
              ))}
            </div>
          </section>

          {/* Deployment / Plan Comparison */}
          <section
            id="plans"
            className="mx-auto max-w-7xl border-t border-white/[0.08] px-4 py-20 sm:px-6 lg:px-8"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium text-[#FF233F]">Deployment Topology</p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white">
                  Zero-cost hobby stack to high-throughput scale.
                </h2>
              </div>
              <div className="inline-flex rounded-lg border border-white/10 bg-[#111111] p-1">
                <button
                  type="button"
                  onClick={() => setBillingCycle('self_hosted')}
                  className={`drago-focus rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    billingCycle === 'self_hosted'
                      ? 'bg-[#26090D] text-white border border-[#E50924]/45'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Self-Hosted Stack
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('managed')}
                  className={`drago-focus rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    billingCycle === 'managed'
                      ? 'bg-[#26090D] text-white border border-[#E50924]/45'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Production Team
                </button>
              </div>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">
              <Card className="flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-zinc-400">For solo developers</p>
                  <h3 className="mt-1 font-display text-xl font-bold text-white">
                    {billingCycle === 'self_hosted' ? 'Vercel Hobby + Neon Free' : 'Indie Node'}
                  </h3>
                  <p className="mt-3 font-mono text-3xl font-bold text-white tabular-nums">
                    $0 <span className="text-xs font-normal text-zinc-400">/ month</span>
                  </p>
                  <ul className="mt-6 space-y-2.5 border-t border-white/[0.08] pt-5 text-sm text-zinc-300">
                    <li>Up to 10 applications & unlimited licenses</li>
                    <li>Single Hono serverless API bundle</li>
                    <li>Console or Resend free-tier email resets</li>
                    <li>Daily cron cleanup for expired nonces</li>
                  </ul>
                </div>
                <Link to="/register" className="mt-8 block">
                  <Button variant="outline" className="w-full">
                    Start Self-Hosting
                  </Button>
                </Link>
              </Card>

              <Card className="flex flex-col justify-between border-[#E50924]/50 bg-[#140b0d]">
                <div>
                  <p className="text-xs font-medium text-[#FF233F]">For active software studios</p>
                  <h3 className="mt-1 font-display text-xl font-bold text-white">
                    {billingCycle === 'self_hosted' ? 'Studio Cluster' : 'Studio Managed'}
                  </h3>
                  <p className="mt-3 font-mono text-3xl font-bold text-white tabular-nums">
                    {billingCycle === 'self_hosted' ? '$20' : '$49'}{' '}
                    <span className="text-xs font-normal text-zinc-400">/ month infra</span>
                  </p>
                  <ul className="mt-6 space-y-2.5 border-t border-white/[0.08] pt-5 text-sm text-zinc-200">
                    <li>Granular ADMIN & MODERATOR RBAC permissions</li>
                    <li>Bulk 1,000-key transactional generation + CSV</li>
                    <li>Multi-device HWID policies & reset cooldowns</li>
                    <li>Firewall dry-run rules & security event alerts</li>
                  </ul>
                </div>
                <Link to="/dashboard" className="mt-8 block">
                  <Button variant="primary" className="w-full">
                    Explore Dashboard
                  </Button>
                </Link>
              </Card>

              <Card className="flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-zinc-400">For multi-language teams</p>
                  <h3 className="mt-1 font-display text-xl font-bold text-white">
                    Full 9-Language SDK Suite
                  </h3>
                  <p className="mt-3 font-mono text-3xl font-bold text-white tabular-nums">
                    Included
                  </p>
                  <ul className="mt-6 space-y-2.5 border-t border-white/[0.08] pt-5 text-sm text-zinc-300">
                    <li>Native C++, C#, Java, Go, Rust, Python, PHP</li>
                    <li>Browser & Node.js TypeScript / JavaScript SDKs</li>
                    <li>Ed25519 signature verification examples</li>
                    <li>Zero owner/admin secrets shipped in clients</li>
                  </ul>
                </div>
                <Link to="/dashboard/sdk-docs" className="mt-8 block">
                  <Button variant="secondary" leftIcon={<Terminal className="h-4 w-4" />} className="w-full">
                    View SDK Docs
                  </Button>
                </Link>
              </Card>
            </div>
          </section>

          {/* FAQ */}
          <section
            id="faq"
            className="mx-auto max-w-4xl border-t border-white/[0.08] px-4 py-20 sm:px-6 lg:px-8"
          >
            <div className="text-center">
              <p className="text-xs font-medium text-[#FF233F]">Technical FAQ</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white">
                Security & deployment questions answered plainly.
              </h2>
            </div>

            <div className="mt-10 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#111111]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="drago-focus flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-white transition-colors hover:bg-white/[0.02]"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-[#FF233F]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm leading-relaxed text-zinc-400">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </main>

        {/* Quiet Footer */}
        <footer className="relative z-10 border-t border-white/[0.08] bg-[#080808]">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <div className="flex flex-col gap-2">
              <BrandLogo size="sm" />
              <p className="text-xs text-zinc-500">
                Self-hosted software authentication, licensing & HWID management.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-xs text-zinc-400">
              <Link to="/login" className="hover:text-white">
                Sign In
              </Link>
              <Link to="/register" className="hover:text-white">
                Register
              </Link>
              <Link to="/forgot-password" className="hover:text-white">
                Reset Password
              </Link>
              <Link to="/dashboard" className="hover:text-white">
                Dashboard
              </Link>
              <span className="inline-flex items-center gap-1.5 text-zinc-500">
                <Server className="h-3.5 w-3.5" />
                DRAGO AUTH © {new Date().getFullYear()}
              </span>
            </div>
          </div>
        </footer>
      </div>
    </PageTransition>
  );
}
