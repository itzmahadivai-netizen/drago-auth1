import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#E50924] text-white border border-[#FF233F]/50 hover:bg-[#FF233F] hover:shadow-[0_0_22px_rgba(255,35,63,0.4)] active:translate-y-[0.5px]',
  secondary:
    'bg-[#26090D] text-zinc-100 border border-[#E50924]/35 hover:border-[#FF233F]/60 hover:bg-[#330d13]',
  outline:
    'bg-transparent text-zinc-200 border border-white/15 hover:border-[#E50924]/55 hover:bg-white/[0.04] hover:text-white',
  ghost:
    'bg-transparent text-zinc-300 border border-transparent hover:bg-white/[0.06] hover:text-white',
  danger:
    'bg-red-950/70 text-red-200 border border-red-500/40 hover:bg-[#E50924] hover:text-white hover:border-[#FF233F]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-6 text-sm gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  className = '',
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={`drago-focus inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap shrink-0 transition-all duration-150 disabled:pointer-events-none disabled:opacity-50 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}
