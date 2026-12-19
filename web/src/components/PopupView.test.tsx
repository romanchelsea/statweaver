import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PopupView } from '@/components/PopupView';
import type { SyncState } from '@/lib/db';
import type { MatchRecord } from '@/lib/types';

afterEach(cleanup);

const NOW = 1_800_000_000_000;
const rec = (accountId: string, win: boolean, agoSec: number): MatchRecord => ({
  key: `${accountId}:1`, accountId, matchId: 1, startTime: NOW / 1000 - agoSec, duration: 1800, win,
});
const st = (accountId: string, status: SyncState['status'], name: string | null = null): SyncState => ({
  accountId, lastSyncAt: 1, status, profile: name ? { accountId, name, avatar: null, rankTier: null } : null,
});

function renderPopup(extra: Partial<Parameters<typeof PopupView>[0]> = {}) {
  const props = {
    accounts: ['1', '2', '3', '4'],
    states: { '1': st('1', 'ok', 'Alice'), '2': st('2', 'token-expired', 'Bob'), '3': st('3', 'private'), '4': st('4', 'error') },
    latest: { '1': rec('1', true, 7200), '2': rec('2', false, 3 * 86400) },
    running: false,
    now: NOW,
    onOpen: vi.fn(),
    onRefresh: vi.fn(),
    ...extra,
  };
  render(<PopupView {...props} />);
  return props;
}

describe('PopupView', () => {
  it('shows one row per account with its latest result', () => {
    renderPopup();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(within(rows[0]).getByText('Alice')).toBeInTheDocument();
    expect(within(rows[0]).getByText(/Won · Today/)).toBeInTheDocument();
    expect(within(rows[1]).getByText(/Lost · 3d ago/)).toBeInTheDocument();
    expect(within(rows[2]).getByText('3')).toBeInTheDocument();
  });

  it('shows sync problems per account', () => {
    renderPopup();
    const rows = screen.getAllByRole('listitem');
    expect(within(rows[1]).getByText('Token expired')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Private')).toBeInTheDocument();
    expect(within(rows[3]).getByText('Sync failed')).toBeInTheDocument();
  });

  it('opens StatWeaver and refreshes', async () => {
    const user = userEvent.setup();
    const p = renderPopup();
    await user.click(screen.getByRole('button', { name: 'Open StatWeaver' }));
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(p.onOpen).toHaveBeenCalledTimes(1);
    expect(p.onRefresh).toHaveBeenCalledTimes(1);
  });

  it('asks for accounts when there are none', () => {
    renderPopup({ accounts: [] });
    expect(screen.getByText('No accounts yet. Open StatWeaver to add them.')).toBeInTheDocument();
  });
});
