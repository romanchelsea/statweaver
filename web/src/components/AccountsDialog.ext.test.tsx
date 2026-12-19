import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const removed = vi.hoisted(() => [] as string[]);
vi.mock('@/platform', async (orig) => ({
  ...(await orig<typeof import('@/platform')>()),
  supportsStratz: true,
  tokenStore: {
    get: async () => ({}),
    set: async () => {},
    remove: async (id: string) => void removed.push(id),
    subscribe: () => () => {},
  },
  useTokens: () => ({}),
}));
vi.mock('@/hooks/useSync', () => ({
  useSync: () => ({ syncAll: vi.fn(async () => {}), running: false, states: {}, stage: {} }),
}));
vi.mock('@/lib/sync', async (orig) => ({
  ...(await orig<typeof import('@/lib/sync')>()),
  removeAccountData: vi.fn(async () => {}),
}));

import { AccountsDialog } from '@/components/AccountsDialog';

afterEach(cleanup);

describe('AccountsDialog in the extension', () => {
  it('shows a token field per account and forgets the token of a removed account', async () => {
    const user = userEvent.setup();
    render(<AccountsDialog open onOpenChange={() => {}} />);
    await user.type(screen.getByRole('textbox', { name: /account ids/i }), '39734272\n86745912');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByLabelText('STRATZ token for 39734272')).toBeInTheDocument();
    expect(screen.getByLabelText('STRATZ token for 86745912')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove 39734272' }));
    await waitFor(() => expect(removed).toEqual(['39734272']));
  });
});
