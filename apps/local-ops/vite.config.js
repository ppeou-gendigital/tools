import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { crx } from '@crxjs/vite-plugin'
import {
  browserFromEnv,
  buildManifest,
  crxBrowser,
  outputDir,
} from './scripts/manifest.mjs'

const base = JSON.parse(
  readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'),
)

const browser = browserFromEnv(process.env.BROWSER)

export default defineConfig({
  plugins: [
    react(),
    crx({ manifest: buildManifest(base, browser), browser: crxBrowser(browser) }),
  ],
  build: {
    outDir: outputDir(browser),
    emptyOutDir: true,
  },
})
