import type { ComponentType, ReactNode } from 'react';
import type { AccountId } from '@/lib/types';

// What shared code needs from the host (Next.js website or browser extension).
// `@/platform` resolves to next.tsx or extension.tsx; both export these names.
export interface LinkProps {
  href: string;
  className?: string;
  children: ReactNode;
}

export type Lazy = <P extends object>(load: () => Promise<{ default: ComponentType<P> }>) => ComponentType<P>;

export interface TokenStore {
  get(): Promise<Record<AccountId, string>>;
  set(accountId: AccountId, token: string): Promise<void>;
  remove(accountId: AccountId): Promise<void>;
  subscribe(fn: () => void): () => void;
}
