import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

export const DRAGO_LOGO_URL =
  'https://raw.githubusercontent.com/itzmahadi009a-arch/MEHEDI-LOGO/main/MEHEDI%20LOGO.ico';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  compact?: boolean;
}

export function BrandLogo({
  size = 'md',
  showText = true,
  compact = false,
}: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'h-7 w-7'
      : size === 'lg'
        ? 'h-10 w-10'
        : 'h-8 w-8';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <span
        className={`${dims} relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E50924]/40 bg-[#26090D] shadow-[0_0_18px_rgba(229,9,36,0.28)]`}
      >
        {!imgFailed ? (
          <img
            src={DRAGO_LOGO_URL}
            alt="DRAGO AUTH logo"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain p-0.5"
          />
        ) : (
          <ShieldCheck className="h-4 w-4 text-[#FF233F]" />
        )}
      </span>
      {showText && !compact && (
        <span className="font-display text-base font-bold tracking-tight text-white">
          DRAGO <span className="text-[#FF233F]">AUTH</span>
        </span>
      )}
    </span>
  );
}
