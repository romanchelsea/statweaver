import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/sync', async (orig) => ({
  ...(await orig<typeof import('@/lib/sync')>()),
  loadConstants: vi.fn(async () => ({ heroes: {}, items: {} })),
  syncAccount: vi.fn(),
  removeAccountData: vi.fn(async () => {}),
}));

const tokens = vi.hoisted(() => ({ value: {} as Record<string, string>, removed: [] as string[] }));
vi.mock('@/platform', async (orig) => ({
  ...(await orig<typeof import('@/platform')>()),
  tokenStore: {
    get: async () => ({ ...tokens.value }),
    set: async () => {},
    remove: async (id: string) => {
      tokens.removed.push(id);
    },
    subscribe: () => () => {},
  },
}));

import { runSync } from '@/hooks/useSync';
import { loadSettings, resetSettingsCache, updateSettings } from '@/lib/settings';
import { removeAccountData, syncAccount } from '@/lib/sync';

const remove = (id: string) => {
  const s = loadSettings();
  updateSettings({ ...s, accounts: s.accounts.filter((a) => a !== id), selected: s.selected.filter((a) => a !== id) });
};

describe('runSync with accounts removed mid-sync', () => {
  beforeEach(() => {
    vi.mocked(syncAccount).mockReset();
    vi.mocked(removeAccountData).mockClear();
    resetSettingsCache();
    updateSettings({ ...loadSettings(), accounts: ['1', '2', '3'], selected: ['1', '2', '3'] });
    tokens.value = {};
    tokens.removed = [];
  });

  it('skips removed accounts and cleans up one removed during its own sync', async () => {
    vi.mocked(syncAccount).mockImplementation(async (id) => {
      if (id === '1') remove('2'); // removed before its turn
      if (id === '3') remove('3'); // removed during its own sync
      return { accountId: id, lastSyncAt: 1, status: 'ok', profile: null };
    });
    await runSync(false);
    expect(vi.mocked(syncAccount).mock.calls.map((c) => c[0])).toEqual(['1', '3']);
    expect(vi.mocked(removeAccountData).mock.calls.map((c) => c[1])).toEqual(['3']);
  });
});

describe('runSync with STRATZ tokens', () => {
  beforeEach(() => {
    vi.mocked(syncAccount).mockReset();
    vi.mocked(removeAccountData).mockClear();
    resetSettingsCache();
    updateSettings({ ...loadSettings(), accounts: ['1', '2'], selected: ['1', '2'] });
    tokens.value = { '1': 'tok' };
    tokens.removed = [];
  });

  it('gives a STRATZ client only to accounts with a token', async () => {
    vi.mocked(syncAccount).mockImplementation(async (id) => ({ accountId: id, lastSyncAt: 1, status: 'ok', profile: null }));
    await runSync(false);
    const deps = Object.fromEntries(vi.mocked(syncAccount).mock.calls.map(([id, d]) => [id, d]));
    expect(deps['1'].stratz).toBeDefined();
    expect(deps['2'].stratz).toBeUndefined();
  });

  it('removes the token of an account removed during its own sync', async () => {
    vi.mocked(syncAccount).mockImplementation(async (id) => {
      if (id === '1') remove('1');
      return { accountId: id, lastSyncAt: 1, status: 'ok', profile: null };
    });
    await runSync(false);
    expect(vi.mocked(removeAccountData).mock.calls.map((c) => c[1])).toEqual(['1']);
    expect(tokens.removed).toEqual(['1']);
  });
});
