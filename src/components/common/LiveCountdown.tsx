import React, { useEffect, useState } from 'react';
import { formatRemainingTime } from '@/src/lib/duration';

export function LiveCountdown({ expiresAt }: { expiresAt: string | null | undefined }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  const { label, expired, lifetime } = formatRemainingTime(expiresAt, nowMs);

  return (
    <span
      className={`font-mono text-xs tabular-nums ${
        lifetime
          ? 'text-emerald-400'
          : expired
            ? 'text-[#FF6B7D]'
            : 'text-zinc-200'
      }`}
    >
      {label}
    </span>
  );
}
