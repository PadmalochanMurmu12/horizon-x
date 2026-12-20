import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Watermelon UI class merging utility
 * Combines conditional clsx logic with tailwind-merge to avoid Tailwind class conflicts.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
