import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: '.',
  entrypointsDir: 'extension/entrypoints',
  publicDir: 'extension/public',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Manta',
    description: 'Every Dota 2 account you own, in one view, including private accounts via STRATZ.',
    permissions: ['storage', 'declarativeNetRequest'],
    host_permissions: ['https://api.stratz.com/*', 'https://api.opendota.com/*'],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'none'",
    },
  },
  vite: () => ({ plugins: [tailwindcss()] }),
});
