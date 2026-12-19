import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createChromeTokenStore, type StorageAreaLike } from './chrome-token-store';
import { createUseTokens } from './use-tokens';

function fakeArea(): StorageAreaLike {
  const data: Record<string, unknown> = {};
  const listeners = new Set<(changes: Record<string, unknown>) => void>();
  return {
    async get(key: string) {
      return key in data ? { [key]: structuredClone(data[key]) } : {};
    },
    async set(items: Record<string, unknown>) {
      Object.assign(data, structuredClone(items));
      listeners.forEach((l) => l(Object.fromEntries(Object.keys(items).map((k) => [k, {}]))));
    },
    onChanged: {
      addListener: (l) => void listeners.add(l),
      removeListener: (l) => void listeners.delete(l),
    },
  };
}

describe('createChromeTokenStore', () => {
  it('stores tokens per account under stratz.tokens', async () => {
    const area = fakeArea();
    const store = createChromeTokenStore(area);
    await store.set('1', 't1');
    await store.set('2', 't2');
    expect(await store.get()).toEqual({ '1': 't1', '2': 't2' });
    expect(await area.get('stratz.tokens')).toEqual({ 'stratz.tokens': { '1': 't1', '2': 't2' } });
  });

  it('removes one account token', async () => {
    const store = createChromeTokenStore(fakeArea());
    await store.set('1', 't1');
    await store.remove('1');
    expect(await store.get()).toEqual({});
  });

  it('notifies subscribers on set and remove, and stops after unsubscribe', async () => {
    const store = createChromeTokenStore(fakeArea());
    const fn = vi.fn();
    const off = store.subscribe(fn);
    await store.set('1', 't1');
    await store.remove('1');
    expect(fn.mock.calls.length).toBeGreaterThanOrEqual(2);
    off();
    fn.mockClear();
    await store.set('2', 't2');
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('createUseTokens', () => {
  it('loads tokens and updates when they change', async () => {
    const store = createChromeTokenStore(fakeArea());
    await store.set('1', 't1');
    const useTokens = createUseTokens(store);
    const { result } = renderHook(() => useTokens());
    await waitFor(() => expect(result.current).toEqual({ '1': 't1' }));
    await act(() => store.set('2', 't2'));
    await waitFor(() => expect(result.current).toEqual({ '1': 't1', '2': 't2' }));
  });

  it('does not show stale tokens after every subscriber has left', async () => {
    const store = createChromeTokenStore(fakeArea());
    await store.set('1', 't1');
    const useTokens = createUseTokens(store);
    const first = renderHook(() => useTokens());
    await waitFor(() => expect(first.result.current).toEqual({ '1': 't1' }));
    first.unmount();
    await store.remove('1');
    const second = renderHook(() => useTokens());
    expect(second.result.current).not.toEqual({ '1': 't1' });
    await waitFor(() => expect(second.result.current).toEqual({}));
  });
});
