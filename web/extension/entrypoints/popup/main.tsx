import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { useLiveQuery } from 'dexie-react-hooks';
import '@/app/globals.css';
import { Providers } from '@/app/providers';
import { PopupView } from '@/components/PopupView';
import { useProfiles } from '@/hooks/useData';
import { useSync } from '@/hooks/useSync';
import { db } from '@/lib/db';
import { useSettings } from '@/lib/settings';
import type { AccountId, MatchRecord } from '@/lib/types';

function Popup() {
  const { settings } = useSettings();
  const { syncAll, running } = useSync();
  const states = useProfiles();
  const latest =
    useLiveQuery(async () => {
      const out: Record<AccountId, MatchRecord | undefined> = {};
      for (const id of settings.accounts) {
        out[id] = await db.records.where('[accountId+startTime]').between([id, -Infinity], [id, Infinity]).last();
      }
      return out;
    }, [settings.accounts.join(',')]) ?? {};

  // Same rule as the full page: sync on open unless the data is still fresh.
  useEffect(() => {
    void syncAll(false);
  }, [syncAll]);

  return (
    <PopupView
      accounts={settings.accounts}
      states={states}
      latest={latest}
      running={running}
      onOpen={() => void chrome.tabs.create({ url: chrome.runtime.getURL('/app.html') })}
      onRefresh={() => void syncAll(true)}
    />
  );
}

createRoot(document.getElementById('root')!).render(
  <Providers>
    <Popup />
  </Providers>,
);
