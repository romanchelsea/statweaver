'use client';
// Website implementation of @/platform. The website has no STRATZ tokens.
import dynamic from 'next/dynamic';
import NextLink from 'next/link';
import { usePathname as useNextPathname } from 'next/navigation';
import { createUseTokens } from './use-tokens';
import type { Lazy, LinkProps, TokenStore } from './types';

export function Link(props: LinkProps) {
  return <NextLink {...props} />;
}

export function usePathname(): string {
  return useNextPathname();
}

export const lazy: Lazy = (load) => dynamic(load, { ssr: false });

export const supportsStratz = false;

export const tokenStore: TokenStore = {
  get: async () => ({}),
  set: async () => {},
  remove: async () => {},
  subscribe: () => () => {},
};

export const useTokens = createUseTokens(tokenStore);
