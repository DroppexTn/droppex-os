import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Fusionne des classes Tailwind (Uniwind) ; la dernière l'emporte en cas de conflit. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
