import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = fileURLToPath(new URL('.', import.meta.url))
const parent = fileURLToPath(new URL('..', import.meta.url))

export default defineConfig({
  plugins: [react()],
  // Lib mode deliberately leaves `process.env.NODE_ENV` for the consumer to
  // define. This bundle has one consumer: a static page with no process.
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  server: {
    // The dev harness imports layout-core.mjs and the example config straight
    // out of the skill folder; Vite refuses files outside its root by default.
    fs: { allow: [here, parent] },
  },
  build: {
    target: 'es2020',
    outDir: '.build',
    emptyOutDir: true,
    sourcemap: false,
    cssCodeSplit: false,
    // One classic script: the generator inlines it into the studio page, and
    // `file://` refuses module imports.
    lib: {
      entry: 'src/main.jsx',
      formats: ['iife'],
      name: 'LayoutStudio',
      fileName: () => 'studio.bundle.js',
    },
  },
})
