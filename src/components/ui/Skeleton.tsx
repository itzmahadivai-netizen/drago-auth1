import React from 'react';
import { BrandLogo } from '@/src/components/common/BrandLogo';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-white/[0.06] ${className}`}
    />
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2.5 p-4">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div key={rIdx} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, cIdx) => (
            <Skeleton key={cIdx} className="h-7 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function DragoLoader({ label = 'Loading workspace...' }: { label?: string }) {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-4 p-8">
      <div className="relative flex items-center justify-center">
        <div className="absolute h-14 w-14 animate-ping rounded-full bg-[#E50924]/20" />
        <div className="relative rounded-xl border border-[#E50924]/40 bg-[#140709] p-2.5 shadow-[0_0_24px_rgba(229,9,36,0.3)]">
          <BrandLogo size="md" showText={false} />
        </div>
      </div>
      <p className="text-xs font-medium text-zinc-400">{label}</p>
    </div>
  );
}
