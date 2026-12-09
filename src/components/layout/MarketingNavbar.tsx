import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from '@/src/components/common/BrandLogo';
import { Button } from '@/src/components/ui/Button';

export function MarketingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const navLinks = [
    { label: 'Features', href: '/#features' },
    { label: 'Architecture', href: '/#how-it-works' },
    { label: 'Plans', href: '/#plans' },
    { label: 'FAQ', href: '/#faq' },
    { label: 'Console', href: '/dashboard' },
  ];

  const handleAnchorClick = (href: string) => {
    setMobileOpen(false);
    if (href.startsWith('/#') && location.pathname === '/') {
      const targetId = href.slice(2);
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#080808]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Title (single clean element) */}
        <Link to="/" className="drago-focus rounded-lg whitespace-nowrap shrink-0">
          <BrandLogo size="md" />
        </Link>

        {/* Zone 2: 4–5 single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {navLinks.map((item) =>
            item.href.startsWith('/#') ? (
              <a
                key={item.label}
                href={item.href}
                onClick={() => handleAnchorClick(item.href)}
                className="drago-focus text-sm font-medium text-zinc-400 underline-offset-4 transition-colors hover:text-white hover:underline whitespace-nowrap shrink-0"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.label}
                to={item.href}
                className="drago-focus text-sm font-medium text-zinc-400 underline-offset-4 transition-colors hover:text-white hover:underline whitespace-nowrap shrink-0"
              >
                {item.label}
              </Link>
            )
          )}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <Link to="/login" className="hidden sm:inline-flex">
            <Button size="sm" variant="primary">
              Sign In
            </Button>
          </Link>
          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="drago-focus inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#111111] text-zinc-200 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/[0.08] bg-[#0d0c0d] px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-2">
            {navLinks.map((item) => (
              <Link
                key={item.label}
                to={item.href}
                onClick={() => handleAnchorClick(item.href)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/[0.05] hover:text-white"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 flex gap-2 border-t border-white/[0.08] pt-3">
              <Link to="/login" className="flex-1" onClick={() => setMobileOpen(false)}>
                <Button variant="primary" className="w-full">
                  Sign In
                </Button>
              </Link>
              <Link to="/register" className="flex-1" onClick={() => setMobileOpen(false)}>
                <Button variant="secondary" className="w-full">
                  Create Account
                </Button>
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
