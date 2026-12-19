// Browser-extension implementation of @/platform (selected by the alias in wxt.config.ts).
import { lazy as reactLazy, Suspense, type ComponentType } from 'react';
import { createChromeTokenStore } from './chrome-token-store';
import { HashLink, useHashPathname } from './hash-router';
import { createUseTokens } from './use-tokens';
import type { Lazy } from './types';

export const Link = HashLink;
export const usePathname = useHashPathname;

export const lazy: Lazy = <P extends object>(load: () => Promise<{ default: ComponentType<P> }>) => {
  const Inner = reactLazy(load);
  return function LazyComponent(props: P) {
    return (
      <Suspense fallback={null}>
        <Inner {...props} />
      </Suspense>
    );
  };
};

export const supportsStratz = true;

export const tokenStore = createChromeTokenStore(chrome.storage.local);

export const useTokens = createUseTokens(tokenStore);
