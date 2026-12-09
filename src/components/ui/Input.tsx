import React, { useId } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, leftIcon, rightSlot, className = '', id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id || generatedId;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium tracking-wide text-zinc-300"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <span className="pointer-events-none absolute left-3 text-zinc-500">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            className={`drago-focus h-10 w-full rounded-lg border bg-[#0c0c0d] text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors ${
              leftIcon ? 'pl-9' : 'pl-3.5'
            } ${rightSlot ? 'pr-10' : 'pr-3.5'} ${
              error
                ? 'border-[#FF233F] focus:border-[#FF233F]'
                : 'border-white/12 hover:border-white/20 focus:border-[#E50924]'
            } ${className}`}
            {...props}
          />
          {rightSlot && (
            <span className="absolute right-2 flex items-center">{rightSlot}</span>
          )}
        </div>
        {error ? (
          <p role="alert" className="text-xs text-[#FF233F]">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-zinc-500">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
