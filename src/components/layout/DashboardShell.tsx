import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AppWindow,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  CreditCard,
  FileCode2,
  Fingerprint,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MonitorSmartphone,
  Settings,
  Shield,
  ShieldCheck,
  UserCog,
  Users,
  Variable,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/src/components/common/BrandLogo';
import { ParticleBackground } from '@/src/components/common/ParticleBackground';
import { RoleBadge } from '@/src/components/ui/Badge';
import { DragoLoader } from '@/src/components/ui/Skeleton';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface NavGroup {
  label: string;
  adminOnly?: boolean;
  items: {
    to: string;
    label: string;
    icon: React.ReactNode;
    end?: boolean;
    adminOnly?: boolean;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    adminOnly: true,
    items: [
      { to: '/dashboard', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
      { to: '/dashboard/applications', label: 'Applications', icon: <AppWindow className="h-4 w-4" /> },
      { to: '/dashboard/licenses', label: 'Licenses', icon: <KeyRound className="h-4 w-4" /> },
      { to: '/dashboard/users', label: 'Users', icon: <Users className="h-4 w-4" /> },
      { to: '/dashboard/subscriptions', label: 'Subscriptions', icon: <CreditCard className="h-4 w-4" /> },
    ],
  },
  {
    label: 'Hardware & Telemetry',
    adminOnly: true,
    items: [
      { to: '/dashboard/devices', label: 'Devices', icon: <MonitorSmartphone className="h-4 w-4" /> },
      { to: '/dashboard/hwid', label: 'HWID Management', icon: <Fingerprint className="h-4 w-4" /> },
      { to: '/dashboard/api-logs', label: 'API Logs', icon: <Activity className="h-4 w-4" /> },
    ],
  },
  {
    label: 'Platform & Security',
    adminOnly: true,
    items: [
      { to: '/dashboard/security', label: 'Security Center', icon: <Shield className="h-4 w-4" /> },
      { to: '/dashboard/announcements', label: 'Announcements', icon: <Megaphone className="h-4 w-4" /> },
      { to: '/dashboard/variables', label: 'App Variables', icon: <Variable className="h-4 w-4" /> },
      { to: '/dashboard/admins', label: 'Admin Management', icon: <UserCog className="h-4 w-4" /> },
      { to: '/dashboard/audit-logs', label: 'Audit Logs', icon: <History className="h-4 w-4" /> },
      { to: '/dashboard/settings', label: 'System Settings', icon: <Settings className="h-4 w-4" /> },
      { to: '/dashboard/sdk-docs', label: 'SDK Docs', icon: <FileCode2 className="h-4 w-4" /> },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/dashboard/profile', label: 'Profile', icon: <ShieldCheck className="h-4 w-4" /> },
      { to: '/dashboard/sessions', label: 'Sessions', icon: <Cpu className="h-4 w-4" /> },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Overview',
  '/dashboard/applications': 'Applications',
  '/dashboard/licenses': 'Licenses',
  '/dashboard/users': 'Users',
  '/dashboard/subscriptions': 'Subscriptions',
  '/dashboard/devices': 'Devices',
  '/dashboard/hwid': 'HWID Management',
  '/dashboard/api-logs': 'API Logs',
  '/dashboard/security': 'Security Center',
  '/dashboard/announcements': 'Announcements',
  '/dashboard/variables': 'Application Variables',
  '/dashboard/admins': 'Admin Management',
  '/dashboard/audit-logs': 'Audit Logs',
  '/dashboard/settings': 'System Settings',
  '/dashboard/sdk-docs': 'SDK Docs',
  '/dashboard/profile': 'Profile',
  '/dashboard/sessions': 'Sessions',
};

export function DashboardShell() {
  const { user, loading, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'Console';

  useEffect(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080808]">
        <DragoLoader label="Verifying session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const isStaff = user.role !== 'USER';
  const visibleGroups = NAV_GROUPS.filter((g) => !g.adminOnly || isStaff);
  const initials = user.username.slice(0, 2).toUpperCase();

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await logout();
    toast({ title: 'Signed out', variant: 'info' });
    navigate('/login');
  };

  const renderNavContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-white/[0.08] px-4">
        <Link to="/" className="drago-focus rounded-lg">
          <BrandLogo size="sm" compact={isCompact} />
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
          className="drago-focus hidden h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-[#141112] text-zinc-400 transition-colors hover:border-[#E50924]/50 hover:text-white lg:inline-flex"
        >
          {isCompact ? (
            <ChevronRight className="h-3.5 w-3.5" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation drawer"
          className="drago-focus inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav
        aria-label="Dashboard navigation"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {visibleGroups.map((group) => (
          <div key={group.label}>
            {!isCompact && (
              <p className="mb-1.5 px-2.5 text-[11px] font-medium text-zinc-500">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={isCompact ? item.label : undefined}
                  className={({ isActive }) =>
                    `drago-focus group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-xs font-medium transition-all duration-150 ${
                      isCompact ? 'justify-center' : ''
                    } ${
                      isActive
                        ? 'bg-[#26090D] text-white border border-[#E50924]/45 shadow-[0_0_20px_rgba(229,9,36,0.22)]'
                        : 'border border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                    }`
                  }
                >
                  <span className="shrink-0">{item.icon}</span>
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/[0.08] p-3">
        {!isCompact ? (
          <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#0c0a0b] px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-zinc-200">{user.username}</p>
              <p className="truncate text-[11px] text-zinc-500">Authenticated</p>
            </div>
            <RoleBadge role={user.role} />
          </div>
        ) : (
          <Link
            to="/dashboard/profile"
            title="Profile"
            className="drago-focus flex h-9 w-full items-center justify-center rounded-lg border border-white/[0.08] bg-[#0c0a0b] text-xs font-semibold text-[#FF233F]"
          >
            {initials}
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative flex min-h-screen bg-[#080808] text-zinc-100">
      <ParticleBackground intensity="subtle" />

      <aside
        className={`relative z-30 hidden shrink-0 border-r border-white/[0.08] bg-[#0b0a0b]/95 backdrop-blur-xl transition-all duration-200 lg:block ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-[#E50924]/45 to-transparent"
        />
        <div className="sticky top-0 h-screen">{renderNavContent(collapsed)}</div>
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -272 }}
              animate={{ x: 0 }}
              exit={{ x: -272 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 h-full w-[264px] border-r border-white/10 bg-[#0b0a0b]"
            >
              {renderNavContent(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#080808]/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="drago-focus inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#111111] text-zinc-200 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <Link
                to="/dashboard"
                className="hidden text-zinc-500 transition-colors hover:text-zinc-200 sm:inline whitespace-nowrap"
              >
                Console
              </Link>
              <span className="hidden text-zinc-600 sm:inline">/</span>
              <h1 className="truncate font-display text-sm font-semibold text-white sm:text-base">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isStaff && (
              <Link to="/dashboard/sdk-docs" className="hidden sm:inline-flex">
                <span className="rounded-lg border border-white/10 bg-[#111111] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-[#E50924]/50 hover:text-white whitespace-nowrap">
                  SDK Reference
                </span>
              </Link>
            )}

            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                aria-expanded={userMenuOpen}
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="drago-focus flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#111111] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#E50924]/45 hover:text-white"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#26090D] font-mono text-[11px] font-semibold text-[#FF233F]">
                  {initials}
                </span>
                <span className="hidden sm:inline">{user.username}</span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-white/12 bg-[#111111] p-1.5 shadow-2xl shadow-black/80">
                  <div className="border-b border-white/[0.08] px-2.5 py-2">
                    <p className="text-xs font-semibold text-white">{user.username}</p>
                    <p className="text-[11px] text-zinc-400">{user.role}</p>
                  </div>
                  <Link
                    to="/dashboard/profile"
                    className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-zinc-300 hover:bg-white/[0.06] hover:text-white"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Profile & Recovery Codes
                  </Link>
                  <Link
                    to="/dashboard/sessions"
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-zinc-300 hover:bg-white/[0.06] hover:text-white"
                  >
                    <Cpu className="h-3.5 w-3.5" />
                    Active Sessions
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-white/[0.08] px-2.5 py-2 text-left text-xs text-[#FF6B7D] hover:bg-[#26090D]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {user.mustChangePassword && location.pathname !== '/dashboard/profile' && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              <span>
                Your password was reset by an administrator. Please update it in Profile.
              </span>
              <Link to="/dashboard/profile" className="font-semibold text-white underline">
                Change Password
              </Link>
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
