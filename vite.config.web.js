// Web (PWA) build: the same board without the CRX plugin, plus a service worker
// so the installed app opens offline.
//
//   npm run build:web   dist-web/
//   npm run serve:web   http://localhost:32002/pwa/favoritos/ (standalone)
//
// The path is pinned in pwa-base.js: a different path changes the service
// worker scope, a different port changes the storage origin.

import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { PWA_BASE } from './pwa-base.js'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

export default defineConfig({
  base: PWA_BASE,
  publicDir: 'public-web',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/icon.svg', 'icons/icon-32.png'],
      manifest: {
        name: 'Favoritos',
        short_name: 'Favoritos',
        description: pkg.description,
        start_url: PWA_BASE,
        scope: PWA_BASE,
        display: 'standalone',
        background_color: '#16171a',
        theme_color: '#16171a',
        categories: ['productivity', 'utilities'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        // Send a page here from the OS share sheet where the browser supports
        // it (Android, ChromeOS). Desktop Chrome is unreliable.
        share_target: {
          action: PWA_BASE,
          method: 'GET',
          params: { url: 'add', title: 'title', text: 'text' },
        },
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // The page flushes and reloads deliberately; do not activate silently.
        skipWaiting: false,
        clientsClaim: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
  },
  preview: {
    port: 32002,
    strictPort: true,
  },
})
