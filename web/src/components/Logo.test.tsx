import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { BrandLogo, BrandMark } from '@/components/Logo';

afterEach(cleanup);

describe('brand images', () => {
  it('BrandMark is the decorative app icon', () => {
    const { container } = render(<BrandMark className="size-7" />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('alt', '');
    expect(img.getAttribute('src')).toMatch(/statweaver-icon/);
    expect(img).toHaveClass('size-7');
  });

  it('BrandLogo is the full StatWeaver logo', () => {
    render(<BrandLogo className="w-64" />);
    const img = screen.getByRole('img', { name: 'StatWeaver, multi-account Dota 2 aggregator' });
    expect(img.getAttribute('src')).toMatch(/statweaver-logo/);
  });
});
