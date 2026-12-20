import React from 'react';
import { cn } from '../../lib/utils';

/**
 * Watermelon UI Badge Primitives
 * Compact status indicators with high-contrast accessibility across light & dark themes.
 */
export const badgeVariants = {
  default:
    'bg-[#005cab] text-white dark:bg-sky-500 dark:text-slate-950',
  secondary:
    'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700',
  destructive:
    'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  success:
    'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  warning:
    'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  outline:
    'text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 bg-transparent'
};

export function Badge({ className, variant = 'default', ...props }) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-[#005cab]',
        badgeVariants[variant] || badgeVariants.default,
        className
      )}
      {...props}
    />
  );
}
