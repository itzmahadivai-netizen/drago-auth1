import React from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  Clock,
  Pause,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

export type BadgeTone =
  | 'neutral'
  | 'active'
  | 'warning'
  | 'danger'
  | 'crimson'
  | 'muted';

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  icon?: 'check' | 'clock' | 'pause' | 'ban' | 'alert' | 'spark' | 'none';
}

const toneStyles: Record<BadgeTone, string> = {
  neutral: 'border-white/15 bg-white/[0.05] text-zinc-200',
  active: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  warning: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
  danger: 'border-[#E50924]/45 bg-[#26090D] text-[#FF6B7D]',
  crimson: 'border-[#FF233F]/45 bg-[#E50924]/15 text-[#FF8A98]',
  muted: 'border-zinc-700/60 bg-zinc-900 text-zinc-400',
};

const iconMap = {
  check: <Check className="h-3 w-3" />,
  clock: <Clock className="h-3 w-3" />,
  pause: <Pause className="h-3 w-3" />,
  ban: <Ban className="h-3 w-3" />,
  alert: <AlertTriangle className="h-3 w-3" />,
  spark: <Sparkles className="h-3 w-3" />,
  none: null,
};

export function Badge({ tone = 'neutral', icon = 'none', children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${toneStyles[tone]}`}
    >
      {icon !== 'none' ? iconMap[icon] : null}
      {children}
    </span>
  );
}

export function statusToBadgeProps(status: string): {
  tone: BadgeTone;
  icon: BadgeProps['icon'];
} {
  switch (status.toLowerCase()) {
    case 'active':
    case 'bound':
    case 'verified':
    case 'enabled':
    case 'mitigated':
      return { tone: 'active', icon: 'check' };
    case 'unused':
    case 'reset_pending':
    case 'normal':
      return { tone: 'neutral', icon: 'spark' };
    case 'suspended':
    case 'important':
    case 'warning':
    case 'medium':
    case 'rate_limited':
      return { tone: 'warning', icon: 'pause' };
    case 'expired':
    case 'low':
    case 'disabled':
      return { tone: 'muted', icon: 'clock' };
    case 'banned':
    case 'revoked':
    case 'blocked':
    case 'rejected':
    case 'critical':
    case 'high':
    case 'urgent':
      return { tone: 'danger', icon: 'ban' };
    default:
      return { tone: 'neutral', icon: 'none' };
  }
}

export function RoleBadge({ role }: { role: string }) {
  if (role === 'OWNER') {
    return (
      <Badge tone="crimson" icon="none">
        <ShieldAlert className="h-3 w-3" />
        OWNER
      </Badge>
    );
  }
  if (role === 'ADMIN') {
    return <Badge tone="danger">ADMIN</Badge>;
  }
  if (role === 'MODERATOR') {
    return <Badge tone="warning">MODERATOR</Badge>;
  }
  return <Badge tone="neutral">USER</Badge>;
}
