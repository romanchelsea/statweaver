'use client';
import { useSyncExternalStore } from 'react';
import type { AccountId } from '@/lib/types';
import type { TokenStore } from './types';

/** Builds a hook that reads a token store; undefined until the first load finishes. */
export function createUseTokens(store: TokenStore): () => Record<AccountId, string> | undefined {
  let snapshot: Record<AccountId, string> | undefined;
  const listeners = new Set<() => void>();
  let unsubscribe: (() => void) | null = null;

  const refresh = () =>
    store.get().then((tokens) => {
      snapshot = tokens;
      listeners.forEach((l) => l());
    });

  function subscribe(fn: () => void): () => void {
    listeners.add(fn);
    if (!unsubscribe) {
      unsubscribe = store.subscribe(() => void refresh());
      void refresh();
    }
    return () => {
      listeners.delete(fn);
      if (!listeners.size && unsubscribe) {
        unsubscribe();
        unsubscribe = null;
        // Nobody is watching the store any more, so this copy can go stale: reload on the next subscribe.
        snapshot = undefined;
      }
    };
  }

  return () => useSyncExternalStore(subscribe, () => snapshot, () => undefined);
}
