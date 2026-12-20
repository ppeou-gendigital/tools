import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { crx } from '@crxjs/vite-plugin'

const manifest = JSON.parse(
  readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'),
)

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // panel.html is loaded by the DevTools page at runtime, so it is not
    // referenced from the manifest and needs an explicit entry.
    rollupOptions: {
      input: { panel: 'panel.html' },
    },
  },
})
