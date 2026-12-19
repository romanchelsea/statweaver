'use client';
import { useSyncExternalStore } from 'react';
import type { LinkProps } from './types';

const pathFromHash = () => window.location.hash.slice(1) || '/';

function subscribe(fn: () => void): () => void {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
}

export function HashLink({ href, className, children }: LinkProps) {
  return (
    <a href={`#${href}`} className={className}>
      {children}
    </a>
  );
}

export function useHashPathname(): string {
  return useSyncExternalStore(subscribe, pathFromHash, () => '/');
}
