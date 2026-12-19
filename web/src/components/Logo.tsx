/* eslint-disable @next/next/no-img-element -- plain <img> works in both the Next.js site and the extension */
import iconImg from '@/assets/statweaver-icon.png';
import logoImg from '@/assets/statweaver-logo.webp';

// Next.js imports images as { src, ... }; Vite (the extension and tests) imports them as a URL string.
const url = (img: string | { src: string }) => (typeof img === 'string' ? img : img.src);

/** The square app icon (also the favicon, src/app/icon.png): header and popup. */
export function BrandMark({ className }: { className?: string }) {
  return <img src={url(iconImg)} alt="" className={className} />;
}

/** The full logo with the StatWeaver wordmark: large placements. */
export function BrandLogo({ className }: { className?: string }) {
  return <img src={url(logoImg)} alt="StatWeaver, multi-account Dota 2 aggregator" className={className} />;
}
