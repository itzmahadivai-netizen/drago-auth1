export type DurationPayload =
  | { mode: 'lifetime' }
  | { mode: 'hours'; amount: number }
  | { mode: 'days'; amount: number }
  | { mode: 'months'; amount: number }
  | { mode: 'years'; amount: number }
  | {
      mode: 'custom';
      years?: number;
      days?: number;
      hours?: number;
      minutes?: number;
    }
  | { mode: 'exact'; exactDateTime: string };

export function previewExpiryDate(duration: DurationPayload): Date | null {
  const now = Date.now();
  if (duration.mode === 'lifetime') return null;
  if (duration.mode === 'hours') {
    return new Date(now + Math.max(1, duration.amount) * 3600 * 1000);
  }
  if (duration.mode === 'days') {
    return new Date(now + Math.max(1, duration.amount) * 86400 * 1000);
  }
  if (duration.mode === 'months') {
    return new Date(now + Math.max(1, duration.amount) * 30 * 86400 * 1000);
  }
  if (duration.mode === 'years') {
    return new Date(now + Math.max(1, duration.amount) * 365 * 86400 * 1000);
  }
  if (duration.mode === 'custom') {
    const totalSec =
      Math.max(0, duration.years ?? 0) * 365 * 86400 +
      Math.max(0, duration.days ?? 0) * 86400 +
      Math.max(0, duration.hours ?? 0) * 3600 +
      Math.max(0, duration.minutes ?? 0) * 60;
    return totalSec > 0 ? new Date(now + totalSec * 1000) : null;
  }
  const parsed = new Date(duration.exactDateTime);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatRemainingTime(expiresAt: string | null | undefined, nowMs: number): {
  label: string;
  expired: boolean;
  lifetime: boolean;
} {
  if (!expiresAt) {
    return { label: 'Lifetime', expired: false, lifetime: true };
  }
  const targetMs = new Date(expiresAt).getTime();
  if (Number.isNaN(targetMs)) {
    return { label: 'Invalid', expired: true, lifetime: false };
  }
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) {
    return { label: 'Expired', expired: true, lifetime: false };
  }

  const years = Math.floor(diffSec / (365 * 86400));
  const days = Math.floor((diffSec % (365 * 86400)) / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;

  const parts: string[] = [];
  if (years > 0) parts.push(`${years}y`);
  if (days > 0 || years > 0) parts.push(`${days}d`);
  parts.push(`${String(hours).padStart(2, '0')}h`);
  parts.push(`${String(mins).padStart(2, '0')}m`);
  parts.push(`${String(secs).padStart(2, '0')}s`);

  return { label: parts.join(' '), expired: false, lifetime: false };
}
