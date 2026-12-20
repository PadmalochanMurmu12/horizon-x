import React from 'react';
import { cn } from '../../lib/utils';

/**
 * Watermelon UI Tabs Primitives
 * Smooth segmented pill switcher with active elevation indicator.
 */
export function Tabs({ value, onValueChange, className, children }) {
  return (
    <div className={cn('w-full', className)}>
      {React.Children.map(children, (child) => {
        if (!React.isValidElement(child)) return child;
        return React.cloneElement(child, { activeValue: value, onValueChange });
      })}
    </div>
  );
}

export function TabsList({ className, activeValue, onValueChange, children, ...props }) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700/60',
        className
      )}
      {...props}
    >
      {React.Children.map(children, (child) => {
        if (!React.isValidElement(child)) return child;
        return React.cloneElement(child, {
          isActive: child.props.value === activeValue,
          onClick: () => onValueChange && onValueChange(child.props.value)
        });
      })}
    </div>
  );
}

export function TabsTrigger({ className, isActive, onClick, children, ...props }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all duration-150 cursor-pointer select-none',
        isActive
          ? 'bg-white dark:bg-slate-900 text-[#005cab] dark:text-sky-400 shadow-xs'
          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function TabsContent({ value, activeValue, className, children, ...props }) {
  if (value !== activeValue) return null;
  return (
    <div className={cn('mt-4 animate-in fade-in duration-150', className)} {...props}>
      {children}
    </div>
  );
}
