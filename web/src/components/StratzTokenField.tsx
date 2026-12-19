'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSync } from '@/hooks/useSync';
import type { SyncState } from '@/lib/db';
import { verifyToken } from '@/lib/stratz';
import type { AccountId } from '@/lib/types';
import { tokenStore, useTokens } from '@/platform';
import { cn } from '@/lib/utils';

const INVALID = 'STRATZ rejected this token. Check that you copied all of it.';
const NETWORK = 'Could not check the token with STRATZ right now. Try again.';
const NO_MATCHES =
  'STRATZ sees no matches for this account with this token. Make sure you generated it while logged in as this account.';

/** Per-account STRATZ token: paste, check, save, forget. The saved token is never shown again. */
export function StratzTokenField({ accountId, status }: { accountId: AccountId; status: SyncState['status'] | undefined }) {
  const tokens = useTokens();
  const { syncAll } = useSync();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const hasToken = !!tokens?.[accountId];
  const expired = hasToken && status === 'token-expired';

  async function onSave() {
    const token = value.trim();
    if (!token) return;
    setBusy(true);
    setMessage(null);
    const r = await verifyToken(token, accountId);
    setBusy(false);
    if (!r.ok) {
      setMessage({ text: r.reason === 'invalid' ? INVALID : NETWORK, error: true });
      return;
    }
    await tokenStore.set(accountId, token);
    setValue('');
    if (!r.hasMatches) setMessage({ text: NO_MATCHES, error: true });
    void syncAll(true);
  }

  async function onForget() {
    await tokenStore.remove(accountId);
    setMessage(null);
  }

  const inputId = `stratz-token-${accountId}`;
  return (
    <div className="flex flex-col gap-1.5 pt-1.5">
      {hasToken ? (
        <div className="flex items-center gap-2 text-xs">
          <span
            className={cn(
              'rounded-md px-1.5 py-0.5 font-medium',
              expired ? 'bg-destructive/15 text-destructive' : 'bg-win/15 text-win',
            )}
          >
            {expired ? 'Expired' : 'Connected'}
          </span>
          <span className="text-muted-foreground">STRATZ token</span>
          <Button variant="ghost" size="sm" className="ml-auto h-6 px-2 text-xs" onClick={() => void onForget()}>
            Forget token
          </Button>
        </div>
      ) : null}
      {!hasToken || expired ? (
        <div className="flex items-center gap-2">
          <label htmlFor={inputId} className="sr-only">
            STRATZ token for {accountId}
          </label>
          <Input
            id={inputId}
            type="password"
            autoComplete="off"
            placeholder={expired ? 'Paste a new STRATZ token' : 'STRATZ token (optional, for private accounts)'}
            className="h-7 text-xs"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button size="sm" className="h-7 text-xs" disabled={busy || !value.trim()} onClick={() => void onSave()}>
            Save token
          </Button>
        </div>
      ) : null}
      {message ? <p className={cn('text-xs', message.error && 'text-destructive')}>{message.text}</p> : null}
      {!hasToken ? (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">How do I get a token?</summary>
          <p className="mt-1">
            In another browser profile or a private window, log into stratz.com with Steam as this account, open
            stratz.com/api and copy your token. It lets StatWeaver read your STRATZ data, stays in this browser only, and
            you can revoke it on stratz.com/api at any time.
          </p>
        </details>
      ) : null}
      <p className="text-[11px] text-muted-foreground">
        Powered by{' '}
        <a href="https://stratz.com" target="_blank" rel="noreferrer" className="underline">
          STRATZ
        </a>
      </p>
    </div>
  );
}
