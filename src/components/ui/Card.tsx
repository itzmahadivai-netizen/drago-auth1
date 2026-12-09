import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const padMap = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({
  padding = 'md',
  interactive = false,
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-xl border border-white/[0.08] bg-[#111111] ${
        interactive
          ? 'transition-colors duration-150 hover:border-[#E50924]/45'
          : ''
      } ${padMap[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function GlassPanel({
  padding = 'md',
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`drago-glass rounded-xl border border-white/[0.1] shadow-2xl shadow-black/50 ${padMap[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
