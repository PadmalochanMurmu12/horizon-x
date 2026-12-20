import React from 'react';
import { cn } from '../../lib/utils';

/**
 * Watermelon UI Input Primitives
 * Modern, rounded-xl form input with smooth focus ring elevation.
 */
export const Input = React.forwardRef(({ className, type = 'text', ...props }, ref) => {
  return (
    <input
      type={type}
      ref={ref}
      className={cn(
        'flex h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-2xs transition-all duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cab] dark:focus-visible:ring-sky-400 focus-visible:border-transparent',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  );
});

Input.displayName = 'Input';
