// Web (PWA) build: the same page as the extension, without the manifest or the
// CRX plugin, plus a service worker so the installed app opens offline.
//
//   npm run dev:web     Vite dev server, no service worker
//   npm run build:web   dist-web/, installable
//   npm run serve:web   static server on http://localhost:32001
//
// The port is pinned: a different port is a different origin, and IndexedDB
// (workspaces, buffers, session) would look empty.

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
      // Prompt instead of swapping the app under an unsaved buffer.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/icon.svg', 'icons/icon-32.png'],
      manifest: {
        name: 'notatnik',
        short_name: 'notatnik',
        description: pkg.description,
        start_url: PWA_BASE,
        scope: PWA_BASE,
        display: 'standalone',
        background_color: '#16171a',
        theme_color: '#16171a',
        categories: ['productivity', 'developer', 'utilities'],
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
      },
      workbox: {
        // Every chunk, the format/minify worker and the icons: the editor must
        // not half-load offline.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // A new worker must wait: the page flushes its state and reloads
        // deliberately. Without this, generateSW calls skipWaiting() itself and
        // the update activates silently under the running page.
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
    port: 32001,
    strictPort: true,
  },
})
