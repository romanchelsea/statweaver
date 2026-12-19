'use client';
import { RefreshCw } from 'lucide-react';
import { BrandMark } from '@/components/Logo';
import { ago } from '@/components/overview/format';
import { Button } from '@/components/ui/button';
import type { SyncState } from '@/lib/db';
import type { AccountId, MatchRecord } from '@/lib/types';
import { cn } from '@/lib/utils';

const PROBLEM: Partial<Record<SyncState['status'], string>> = {
  'token-expired': 'Token expired',
  private: 'Private',
  error: 'Sync failed',
};

export interface PopupViewProps {
  accounts: AccountId[];
  states: Record<AccountId, SyncState | undefined>;
  latest: Record<AccountId, MatchRecord | undefined>;
  running: boolean;
  /** ms; defaults to the current time (for tests). */
  now?: number;
  onOpen(): void;
  onRefresh(): void;
}

/** Toolbar popup: each account's latest match and sync status. Charts live in the full page. */
export function PopupView({ accounts, states, latest, running, now, onOpen, onRefresh }: PopupViewProps) {
  return (
    <div className="flex w-80 flex-col gap-3 p-3">
      <div className="flex items-center gap-2">
        <BrandMark className="size-6 rounded-md" />
        <span className="font-semibold">StatWeaver</span>
        <Button variant="outline" size="sm" className="ml-auto" onClick={onRefresh} disabled={running}>
          <RefreshCw className={cn('size-4', running && 'animate-spin')} aria-hidden />
          Refresh
        </Button>
      </div>
      {accounts.length ? (
        <ul className="flex flex-col gap-1">
          {accounts.map((id) => {
            const st = states[id];
            const last = latest[id];
            const problem = st ? PROBLEM[st.status] : undefined;
            return (
              <li key={id} className="flex items-center gap-2 rounded-lg border bg-muted/30 px-2 py-1.5 text-sm">
                {st?.profile?.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={st.profile.avatar} alt="" className="size-5 rounded-full" />
                ) : null}
                <span className="min-w-0 flex-1 truncate">{st?.profile?.name ?? id}</span>
                {last ? (
                  <span className={cn('text-xs', last.win ? 'text-win' : 'text-loss')}>
                    {last.win ? 'Won' : 'Lost'} · {ago(last.startTime, now)}
                  </span>
                ) : null}
                {problem ? <span className="text-xs text-destructive">{problem}</span> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No accounts yet. Open StatWeaver to add them.</p>
      )}
      <Button onClick={onOpen}>Open StatWeaver</Button>
    </div>
  );
}
