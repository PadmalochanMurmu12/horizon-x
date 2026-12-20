import React from 'react';
import { cn } from '../../lib/utils';

/**
 * Watermelon UI Button Component
 * Built with accessible focus rings, micro-interaction scaling, and fluid states.
 */
export const buttonVariants = {
  variant: {
    default:
      'bg-[#005cab] text-white hover:bg-[#004786] dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 shadow-sm active:scale-[0.98]',
    destructive:
      'bg-red-600 text-white hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600 shadow-xs active:scale-[0.98]',
    outline:
      'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60 shadow-2xs',
    secondary:
      'bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
    ghost:
      'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300',
    link:
      'text-[#005cab] dark:text-sky-400 underline-offset-4 hover:underline p-0 h-auto',
    success:
      'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 shadow-sm active:scale-[0.98]'
  },
  size: {
    default: 'h-10 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl',
    sm: 'h-8 px-3 text-xs font-semibold rounded-lg',
    lg: 'h-12 px-6 text-sm sm:text-base font-extrabold rounded-2xl',
    icon: 'h-9 w-9 p-0 rounded-xl flex items-center justify-center'
  }
};

export const Button = React.forwardRef(
  ({ className, variant = 'default', size = 'default', disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled}
        className={cn(
          'inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all duration-150',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cab] dark:focus-visible:ring-sky-400 focus-visible:ring-offset-2',
          'disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none',
          buttonVariants.variant[variant] || buttonVariants.variant.default,
          buttonVariants.size[size] || buttonVariants.size.default,
          className
        )}
        {...props}
      >
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
