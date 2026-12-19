import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HashLink, useHashPathname } from './hash-router';

afterEach(() => {
  window.location.hash = '';
});

describe('HashLink', () => {
  it('renders a hash href', () => {
    render(<HashLink href="/matches">Matches</HashLink>);
    expect(screen.getByRole('link', { name: 'Matches' })).toHaveAttribute('href', '#/matches');
  });
});

describe('useHashPathname', () => {
  it('is "/" when the hash is empty', () => {
    const { result } = renderHook(() => useHashPathname());
    expect(result.current).toBe('/');
  });

  it('follows hash changes', () => {
    const { result } = renderHook(() => useHashPathname());
    act(() => {
      window.location.hash = '#/activity';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(result.current).toBe('/activity');
  });
});
