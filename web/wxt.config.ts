import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  // WXT always maps @ to srcDir, which matches the website's @/* -> src/*.
  srcDir: 'src',
  entrypointsDir: '../extension/entrypoints',
  publicDir: 'extension/public',
  modules: ['@wxt-dev/module-react'],
  // Swap in the extension implementation of @/platform.
  alias: {
    '@/platform': path.resolve(__dirname, 'src/platform/extension.tsx'),
  },
  manifest: {
    name: 'StatWeaver',
    description: 'Every Dota 2 account you own, in one view, including private accounts via STRATZ.',
    permissions: ['storage', 'declarativeNetRequest'],
    host_permissions: ['https://api.stratz.com/*', 'https://api.opendota.com/*'],
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' },
    action: { default_title: 'StatWeaver' },
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'none'",
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});
