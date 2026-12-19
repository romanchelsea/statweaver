import type { AccountId } from '@/lib/types';
import type { TokenStore } from './types';

// The subset of chrome.storage.StorageArea the token store uses.
export interface StorageAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  onChanged?: {
    addListener(fn: (changes: Record<string, unknown>) => void): void;
    removeListener(fn: (changes: Record<string, unknown>) => void): void;
  };
}

const KEY = 'stratz.tokens';

export function createChromeTokenStore(area: StorageAreaLike): TokenStore {
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  async function get(): Promise<Record<AccountId, string>> {
    const v = (await area.get(KEY))[KEY];
    return v && typeof v === 'object' ? { ...(v as Record<AccountId, string>) } : {};
  }

  return {
    get,
    async set(accountId, token) {
      await area.set({ [KEY]: { ...(await get()), [accountId]: token } });
      emit();
    },
    async remove(accountId) {
      const tokens = await get();
      delete tokens[accountId];
      await area.set({ [KEY]: tokens });
      emit();
    },
    subscribe(fn) {
      listeners.add(fn);
      // Other extension pages (the popup, another tab) change storage too.
      const onChanged = (changes: Record<string, unknown>) => {
        if (KEY in changes) fn();
      };
      area.onChanged?.addListener(onChanged);
      return () => {
        listeners.delete(fn);
        area.onChanged?.removeListener(onChanged);
      };
    },
  };
}
