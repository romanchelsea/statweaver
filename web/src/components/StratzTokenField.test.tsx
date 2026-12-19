import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const env = vi.hoisted(() => ({ syncAll: null as unknown as ReturnType<typeof import('vitest').vi.fn> }));

vi.mock('@/platform', async (orig) => {
  const { createChromeTokenStore } = await import('@/platform/chrome-token-store');
  const { createUseTokens } = await import('@/platform/use-tokens');
  const data: Record<string, unknown> = {};
  const tokenStore = createChromeTokenStore({
    get: async (k: string) => (k in data ? { [k]: structuredClone(data[k]) } : {}),
    set: async (items: Record<string, unknown>) => void Object.assign(data, structuredClone(items)),
  });
  return {
    ...(await orig<typeof import('@/platform')>()),
    supportsStratz: true,
    tokenStore,
    useTokens: createUseTokens(tokenStore),
  };
});
vi.mock('@/hooks/useSync', () => ({
  useSync: () => ({ syncAll: env.syncAll, running: false, states: {}, stage: {} }),
}));

import { StratzTokenField } from '@/components/StratzTokenField';
import { tokenStore } from '@/platform';

const TOKEN = 'tok-secret-xyz';
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  env.syncAll = vi.fn(async () => {});
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  for (const id of Object.keys(await tokenStore.get())) await tokenStore.remove(id);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function paste(token: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(/STRATZ token for 123/i), token);
  await user.click(screen.getByRole('button', { name: 'Save token' }));
}

describe('StratzTokenField', () => {
  it('rejects an invalid token without saving it', async () => {
    fetchMock.mockResolvedValue(json(401, {}));
    render(<StratzTokenField accountId="123" status={undefined} />);
    await paste(TOKEN);
    expect(await screen.findByText(/STRATZ rejected this token/i)).toBeInTheDocument();
    expect(await tokenStore.get()).toEqual({});
    expect(env.syncAll).not.toHaveBeenCalled();
  });

  it('saves a working token, shows Connected and resyncs', async () => {
    fetchMock.mockResolvedValue(json(200, { data: { player: { steamAccount: { name: 'Owner' }, matches: [{ id: 1 }] } } }));
    render(<StratzTokenField accountId="123" status="ok" />);
    await paste(TOKEN);
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(await tokenStore.get()).toEqual({ '123': TOKEN });
    expect(env.syncAll).toHaveBeenCalledWith(true);
    expect(document.body.innerHTML).not.toContain(TOKEN);
  });

  it('warns but saves when STRATZ sees no matches with the token', async () => {
    fetchMock.mockResolvedValue(json(200, { data: { player: { steamAccount: { name: 'X' }, matches: [] } } }));
    render(<StratzTokenField accountId="123" status={undefined} />);
    await paste(TOKEN);
    expect(await screen.findByText(/STRATZ sees no matches for this account with this token/i)).toBeInTheDocument();
    expect(await tokenStore.get()).toEqual({ '123': TOKEN });
  });

  it('shows Expired for a token STRATZ rejected during sync', async () => {
    await tokenStore.set('123', TOKEN);
    render(<StratzTokenField accountId="123" status="token-expired" />);
    expect(await screen.findByText('Expired')).toBeInTheDocument();
  });

  it('forgets a saved token', async () => {
    await tokenStore.set('123', TOKEN);
    render(<StratzTokenField accountId="123" status="ok" />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Forget token' }));
    await waitFor(async () => expect(await tokenStore.get()).toEqual({}));
    expect(await screen.findByLabelText(/STRATZ token for 123/i)).toBeInTheDocument();
  });

  it('links to STRATZ', async () => {
    await act(async () => {
      render(<StratzTokenField accountId="123" status={undefined} />);
    });
    expect(screen.getByRole('link', { name: /STRATZ/ })).toHaveAttribute('href', 'https://stratz.com');
  });
});
